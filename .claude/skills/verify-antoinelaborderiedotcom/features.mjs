import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const PROD = "https://antoinelaborderie.com";

const LOCALES = {
  en: { home: "/", legal: "/legal-notice", nav: "Primary navigation", switchTo: "FR", legalLink: "Legal notice", homeLink: "Home", backHome: "Back to home", ogLocale: "en_GB" },
  fr: { home: "/fr", legal: "/fr/mentions-legales", nav: "Navigation principale", switchTo: "EN", legalLink: "Mentions légales", homeLink: "Accueil", backHome: "Retour à l’accueil", ogLocale: "fr_FR" },
};
const HOME_ALTERNATES = { en: `${PROD}/`, fr: `${PROD}/fr`, "x-default": `${PROD}/` };
const LEGAL_ALTERNATES = { en: `${PROD}/legal-notice`, fr: `${PROD}/fr/mentions-legales`, "x-default": `${PROD}/legal-notice` };

const OLD_LINKS = [
  ["/en", "/"],
  ["/en/", "/"],
  ["/fr/", "/fr"],
  ["/legal-notice/", "/legal-notice"],
  ["/fr/mentions-legales/", "/fr/mentions-legales"],
  ["/concept", "/"],
  ["/concept/", "/"],
  ["/concept/fr", "/fr"],
  ["/concept/fr/", "/fr"],
  ["/concept-spatial", "/"],
  ["/concept-spatial/", "/"],
  ["/concept-spatial/fr", "/fr"],
  ["/concept-spatial/fr/", "/fr"],
];

// Every detail page of src/pages.rs. `sections` counts the article sections: three, or five on the profile (four of text and the open source list).
const PROFILE = ["/#projects", "/fr#projects"];
const SERVICES = ["/#services", "/fr#services"];
const PEAKSYS = ["/work/peaksys", "/fr/realisations/peaksys"];
const HELLOWORK = ["/work/hellowork", "/fr/realisations/hellowork"];
const DETAIL_PAGES = [
  { en: "/work/peaksys", fr: "/fr/realisations/peaksys", related: SERVICES },
  { en: "/work/hellowork", fr: "/fr/realisations/hellowork", related: SERVICES },
  { en: "/devex-audit", fr: "/fr/audit-devex", related: HELLOWORK },
  { en: "/agentic-coding", fr: "/fr/agentic-coding", related: PEAKSYS },
  { en: "/ai-integration", fr: "/fr/integration-ia", related: HELLOWORK },
  { en: "/backstage", fr: "/fr/backstage", related: PEAKSYS },
  { en: "/automation", fr: "/fr/automatisation", related: PEAKSYS },
  { en: "/full-stack-developer", fr: "/fr/developpeur-fullstack", related: HELLOWORK },
  { en: "/experience", fr: "/fr/parcours", related: PROFILE, sections: 5 },
  { en: "/guides/ai-feature-cost", fr: "/fr/guides/cout-integration-ia", related: ["/ai-integration", "/fr/integration-ia"] },
  { en: "/guides/coding-agents", fr: "/fr/guides/agents-de-code", related: ["/agentic-coding", "/fr/agentic-coding"] },
  { en: "/guides/choosing-backstage", fr: "/fr/guides/choisir-backstage", related: ["/backstage", "/fr/backstage"] },
  { en: "/guides/migrating-repositories", fr: "/fr/guides/migration-multi-depots", related: PEAKSYS },
  { en: "/guides/ai-roi", fr: "/fr/guides/roi-ia", related: ["/devex-audit", "/fr/audit-devex"] },
];
const DETAIL_PATHS = DETAIL_PAGES.flatMap((page) => [page.en, page.fr]);

const HTML_CACHE = "public, max-age=300";
const ASSET_CACHE = "public, max-age=86400";
const FONT_CACHE = "public, max-age=31536000, immutable";
const HSTS = "max-age=31536000";

const eachLocale = async (run) => {
  for (const [lang, locale] of Object.entries(LOCALES)) await run(lang, locale);
};
const pathOf = (page) => new URL(page.url()).pathname;
const attribute = (page, selector, name) => page.locator(selector).first().getAttribute(name);

async function alternates(page) {
  return Object.fromEntries(await page.locator('link[rel="alternate"][hreflang]').evaluateAll((links) => links.map((link) => [link.hreflang, link.href])));
}

async function indexablePage(t, route, lang, canonical, expectedAlternates) {
  const page = await t.page();
  const response = await page.open(route);
  assert.equal(response.status(), 200);
  assert.equal(response.headers()["cache-control"], HTML_CACHE);
  assert.equal(await attribute(page, "html", "lang"), lang);
  assert.equal(await page.locator("h1").count(), 1, "exactly one h1");
  assert.ok((await page.title()).length > 10, "a title");
  assert.ok((await attribute(page, 'meta[name="description"]', "content")).length > 40, "a meta description");
  assert.equal(await attribute(page, 'link[rel="canonical"]', "href"), canonical);
  assert.deepEqual(await alternates(page), expectedAlternates);
  assert.equal(await page.locator('meta[name="robots"]').count(), 0, "no robots meta: the page is indexable");
  return page;
}

async function scrollSettled(t, page) {
  let last = -1;
  await t.until(async () => {
    const now = await page.evaluate(() => window.scrollY);
    const still = now === last;
    last = now;
    return still;
  }, "the smooth scroll to end");
}

// Every target runs with a key: `launch` sets a placeholder on local and image,
// and the cluster sets prod's. A home page without the snippet has lost its key.
async function sdkLoaded(t, page) {
  assert.ok((await page.content()).includes("posthog.init"), `${pathOf(page)} has no PostHog snippet: the server read no usable POSTHOG_KEY`);
  await t.until(() => page.evaluate(() => window.posthog?.__loaded === true), "the PostHog SDK to load from eu-assets.i.posthog.com", 20000);
}

const home = {
  id: "home",
  checks: [
    {
      id: "home-page",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await indexablePage(t, locale.home, lang, HOME_ALTERNATES[lang], HOME_ALTERNATES);
          for (const id of ["projects", "services", "about", "skills", "experience", "faq", "guides", "contact"]) {
            assert.equal(await page.locator(`#${id}`).count(), 1, `section #${id}`);
          }
          await t.shot(page, lang);
        });
      },
    },
    {
      id: "home-nav",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page();
          await page.open(locale.home);
          const nav = page.getByRole("navigation", { name: locale.nav });
          for (const hash of ["#projects", "#services", "#about", "#guides", "#contact"]) {
            await nav.locator(`a[href="${hash}"]`).click();
            const top = await t.until(async () => {
              const box = await page.locator(hash).boundingBox();
              return box.y > -5 && box.y < 400 ? { y: Math.round(box.y) } : null;
            }, `${hash} to scroll to the top of the viewport`);
            t.note(`${lang}: nav link ${hash} -> section top at ${top.y}px`);
          }
          await page.evaluate(() => window.scrollTo(0, 0));
          await scrollSettled(t, page);
          await page.locator('header a.text-link[href="#services"]').click();
          await t.until(async () => (await page.locator("#services").boundingBox()).y < 400, "the hero link to scroll to #services");
          t.note(`${lang}: hero link to #services scrolls to the section`);
        });
      },
    },
    {
      id: "home-services",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page();
          await page.open(locale.home);
          const visible = await page.locator("#services article h3").allTextContents();
          const data = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
          const structured = data["@graph"].filter((item) => item["@type"] === "Service").map((item) => item.name);
          assert.equal(visible.length, 6, "six service cards");
          assert.equal(await page.locator('#services article a.text-link[href^="/"]').count(), 6, "each card links to its own page");
          assert.deepEqual([...structured].sort(), [...visible].sort(), "JSON-LD services match the visible cards");
          t.note(`${lang}: ${visible.join(" | ")}`);
        });
      },
    },
    {
      id: "home-language-switch",
      async run(t) {
        const page = await t.page();
        await page.open("/");
        await page.getByRole("navigation", { name: LOCALES.en.nav }).getByRole("link", { name: "FR", exact: true }).click();
        await page.waitForURL("**/fr");
        assert.equal(await attribute(page, "html", "lang"), "fr");
        t.note(`click FR -> ${pathOf(page)} lang=fr`);
        await page.getByRole("navigation", { name: LOCALES.fr.nav }).getByRole("link", { name: "EN", exact: true }).click();
        await t.until(() => pathOf(page) === "/", "the English home");
        assert.equal(await attribute(page, "html", "lang"), "en");
        t.note(`click EN -> ${pathOf(page)} lang=en`);
      },
    },
    {
      id: "home-contact",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page();
          await page.open(locale.home);
          const mailto = await page.locator('a[href^="mailto:"]').evaluateAll((links) => links.map((link) => link.getAttribute("href")));
          assert.equal(mailto.length, 1, "one email link, in the closing section");
          assert.match(mailto[0], /^mailto:[^?]+$/);
          assert.equal(await page.locator('a[href="#contact"]').count() > 0, true, "the navigation and hero lead to #contact");
          const malt = page.locator('a[href^="https://www.malt.fr/profile/"]');
          assert.equal(await malt.count(), 2, "a Malt profile link in the contact and the about sections");
          assert.equal(new Set(await malt.evaluateAll((links) => links.map((link) => link.href))).size, 1, "both go to the same profile");
          const form = page.locator("form#brief");
          assert.ok(await form.isVisible(), "the enquiry form is shown when JavaScript runs");
          assert.equal(await page.locator("form").count(), 1, "one form");
          t.note(`${lang}: ${mailto[0]}, Malt link ${await malt.first().getAttribute("href")}, form#brief visible`);
        });
      },
    },
    {
      id: "home-without-javascript",
      async run(t) {
        const page = await t.page({ js: false });
        await page.open("/");
        const state = await page.evaluate(() => ({
          classes: document.documentElement.className,
          hidden: [...document.querySelectorAll("#services article, .work-scene, #faq details, #guides a, #contact a")].filter((element) => getComputedStyle(element).opacity !== "1" || getComputedStyle(element).visibility !== "visible").length,
          launchShown: document.querySelector(".launch").getBoundingClientRect().height > 0,
          formShown: document.querySelector("form#brief").getBoundingClientRect().height > 0,
        }));
        assert.equal(state.classes, "studio-no-js");
        assert.equal(state.launchShown, false, "the demo button waits for JavaScript");
        assert.equal(state.formShown, false, "the enquiry form waits for JavaScript");
        assert.equal(state.hidden, 0, "no content waits for JavaScript to appear");
        await page.locator("#scene-peaksys summary").click();
        assert.equal(await page.locator("#scene-peaksys details").getAttribute("open"), "");
        await t.shot(page, "no-js");
      },
    },
    {
      id: "home-social-preview",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page();
          await page.open(locale.home);
          assert.equal(await attribute(page, 'meta[property="og:locale"]', "content"), locale.ogLocale);
          assert.equal(await attribute(page, 'meta[name="twitter:card"]', "content"), "summary_large_image");
          const image = new URL(await attribute(page, 'meta[property="og:image"]', "content"));
          assert.equal(image.origin, PROD);
          assert.equal(await attribute(page, 'meta[name="twitter:image"]', "content"), image.href);
          const res = await t.get(`${image.pathname}${image.search}`);
          assert.equal(res.status, 200);
          assert.equal(res.headers["content-type"], "image/png");
          assert.equal(res.bytes.subarray(1, 4).toString(), "PNG");
        });
      },
    },
  ],
};

const interactions = {
  id: "interactions",
  checks: [
    {
      id: "selected-work-index",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const current = (page) => page.locator("[data-stage-link][aria-current]").evaluateAll((links) => links.map((link) => link.dataset.stageLink));
          for (const stage of ["peaksys", "hellowork", "royalcanin"]) {
            const page = await t.page();
            await page.open(locale.home);
            const elsewhere = stage === "peaksys" ? "royalcanin" : "peaksys";
            await page.evaluate((id) => document.querySelector(`#scene-${id}`).scrollIntoView({ block: "start", behavior: "instant" }), elsewhere);
            await t.until(async () => (await current(page)).join() === elsewhere, `the ${elsewhere} link to be current before the click`);
            await scrollSettled(t, page);
            const link = page.locator(`a[data-stage-link="${stage}"]`);
            assert.ok(await link.locator("svg use").isVisible(), `${stage} has a mission icon`);
            assert.ok((await link.locator("small").innerText()).trim(), `${stage} has a mission summary`);
            await link.click();
            await t.until(async () => (await current(page)).join() === stage, `the ${stage} link to be the only current one`);
            await scrollSettled(t, page);
            assert.ok(Math.abs((await page.locator(`#scene-${stage}`).boundingBox()).y) < 400, `#scene-${stage} is at the top of the viewport`);
            assert.equal(await page.locator("body").getAttribute("data-active-scene"), "work");
          }
          t.note(`${lang}: each mission has an icon and summary, scrolls to its project and becomes the only current link`);
        });
      },
    },
    {
      id: "service-carousel",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page({ reducedMotion: "reduce" });
          await page.open(locale.home);
          const services = page.locator("#services");
          const cards = services.locator("article");
          const titles = await cards.locator("h3").allTextContents();
          const active = services.locator('article:not([aria-hidden])');
          const check = async (index) => {
            assert.equal(await active.locator("h3").innerText(), titles[index]);
            assert.equal(await services.locator("button[aria-current]").getAttribute("aria-label"), titles[index]);
          };
          await check(0);
          await services.getByRole("button", { name: lang === "fr" ? "Offre précédente" : "Previous service" }).click();
          await check(5);
          await services.getByRole("button", { name: lang === "fr" ? "Offre suivante" : "Next service" }).click();
          await check(0);
          await active.dragTo(cards.last());
          await check(1);
          assert.equal(pathOf(page), locale.home);
          await services.getByRole("button", { name: titles[3], exact: true }).click();
          await check(3);
          t.note(`${lang}: arrows wrap, dragging left selects the next offer without navigating, and the dot selects ${titles[3]}`);
          await t.shot(page, lang);
        });
      },
    },
    {
      id: "service-rotation",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page({ reducedMotion: "no-preference" });
          // A controllable clock proves the 7 second turns and the holds without waiting them out.
          await page.clock.install();
          await page.open(locale.home);
          const services = page.locator("#services");
          const titles = await services.locator("article h3").allTextContents();
          const selected = () => services.locator("button[aria-current]").getAttribute("aria-label");
          const rotation = services.getByRole("button", { name: lang === "fr" ? "Défilement automatique" : "Automatic rotation" });
          const turns = async (index, what) => {
            await page.clock.runFor(7000);
            assert.equal(await selected(), titles[index], what);
          };
          const holds = async (index, what) => {
            await page.clock.runFor(15000);
            assert.equal(await selected(), titles[index], what);
          };
          const leave = () => page.mouse.move(5, 10);
          await services.locator(".service-cards").evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
          // The IntersectionObserver that starts the timer runs on a real frame, not on the clock.
          await page.waitForTimeout(500);
          assert.equal(await selected(), titles[0]);
          await turns(1, "the cards turn by themselves");
          await services.locator("article:not([aria-hidden])").hover();
          await holds(1, "a hovering pointer holds the offer");
          await leave();
          await turns(2, "the cards turn again when the pointer leaves");
          await rotation.click();
          await leave();
          assert.equal(await rotation.getAttribute("aria-pressed"), "false");
          await holds(2, "the pause button holds the offer");
          await rotation.click();
          await leave();
          assert.equal(await rotation.getAttribute("aria-pressed"), "true");
          await turns(3, "the play button restarts the turns");
          await page.keyboard.press("ArrowRight");
          await holds(4, "the right arrow key selects the next offer and stops the turns");
          assert.equal(await rotation.getAttribute("aria-pressed"), "false");
          await page.keyboard.press("ArrowLeft");
          assert.equal(await selected(), titles[3], "the left arrow key selects the previous offer");
          const side = services.locator('article[data-position="1"]');
          const { width, height } = await side.boundingBox();
          await side.click({ position: { x: width - 30, y: height / 2 } });
          assert.equal(await selected(), titles[4], "a click on a side card selects it");
          assert.equal(pathOf(page), locale.home, "a click on a side card opens no page");
          await t.shot(page, lang);
          t.note(`${lang}: turns every 7 s, holds under the pointer and when paused, arrow keys and a side card select without leaving the page`);
        });
      },
    },
    {
      id: "scroll-follows-reading",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page();
          await page.open(locale.home);
          await page.mouse.move(640, 400);
          const trail = [];
          const record = async () => {
            const scene = await page.locator("body").getAttribute("data-active-scene");
            const stage = scene === "work" ? `work:${await page.locator("[data-stage-link][aria-current]").getAttribute("data-stage-link")}` : scene;
            if (trail.at(-1) !== stage) trail.push(stage);
          };
          const height = await page.evaluate(() => document.body.scrollHeight);
          for (let y = 0; y < height; y += 200) {
            await page.mouse.wheel(0, 200);
            await page.waitForTimeout(60);
            await record();
          }
          await scrollSettled(t, page);
          await record();
          assert.deepEqual(trail, ["signal", "work:peaksys", "work:hellowork", "work:royalcanin", "signal", "flow", "faq", "guides", "contact"]);
          t.note(`${lang}: wheel to the bottom -> ${trail.join(" > ")}`);
          await t.shot(page, `${lang}-bottom`);
        });
      },
    },
    {
      id: "work-details",
      async run(t) {
        const page = await t.page();
        await page.open("/");
        const details = page.locator("#scene-peaksys details");
        await details.locator("summary").click();
        await details.locator(".evidence-grid").waitFor({ state: "visible" });
        await t.shot(page, "open");
        await details.locator("summary").click();
        await details.locator(".evidence-grid").waitFor({ state: "hidden" });
      },
    },
    {
      id: "workflow-animation",
      async run(t) {
        const page = await t.page({ reducedMotion: "no-preference" });
        await page.open("/");
        const button = page.locator(".playback");
        const waitFor = (state) => t.until(() => page.evaluate((expected) => {
          const animations = document.querySelector(".automation").getAnimations({ subtree: true });
          return animations.length > 0 && animations.every((animation) => animation.playState === expected);
        }, state), `the workflow animations to be ${state}`);
        await waitFor("running");
        assert.equal(await button.getAttribute("aria-pressed"), "false");
        await t.shot(page, "running");
        await button.click();
        await waitFor("paused");
        assert.equal(await button.getAttribute("aria-pressed"), "true");
        await button.click();
        await waitFor("running");
        await page.evaluate(() => document.querySelector("#scene-peaksys").scrollIntoView({ behavior: "instant" }));
        await waitFor("paused");
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await waitFor("running");
        await page.emulateMedia({ reducedMotion: "reduce" });
        await button.waitFor({ state: "hidden" });
        assert.equal(await page.evaluate(() => document.getAnimations().filter((animation) => animation instanceof CSSAnimation).length), 0, "no CSS animation runs under reduced motion");
        t.note("play, pause, pause when off screen, and no animation under reduced motion");
      },
    },
    {
      id: "no-pointer-light",
      async run(t) {
        const page = await t.page();
        await page.open("/");
        await page.mouse.move(321, 234);
        assert.equal(await page.locator(".pointer-light").count(), 0);
        assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue("--pointer-x")), "");
      },
    },
    {
      id: "no-script-errors",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page();
          await page.open(locale.home);
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
          await page.waitForTimeout(500);
          assert.deepEqual(page.seen.errors, []);
          assert.equal(await attribute(page, "html", "class"), "studio-no-js studio-js");
        });
      },
    },
  ],
};

const decode = (text) => text.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16))).replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const tag = (html, pattern) => html.match(pattern)?.[1];

const detailPages = {
  id: "detail-pages",
  checks: [
    {
      id: "detail-metadata",
      async run(t) {
        for (const page of DETAIL_PAGES) {
          for (const lang of ["en", "fr"]) {
            const route = page[lang];
            const res = await t.get(route);
            assert.equal(res.status, 200, route);
            assert.equal(res.headers["cache-control"], HTML_CACHE, route);
            const html = res.text;
            assert.equal(tag(html, /<html lang="(\w+)"/), lang, `${route} lang`);
            assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1, `${route} has one h1`);
            const h1 = decode(tag(html, /<h1[^>]*>(.*?)<\/h1>/s));
            assert.equal(decode(tag(html, /<title>(.*?)<\/title>/s)), `${h1} | Antoine Laborderie`, `${route} title`);
            assert.ok(decode(tag(html, /<meta name="description" content="(.*?)"/s)).length > 40, `${route} description`);
            assert.equal(tag(html, /<link rel="canonical" href="(.*?)"/), `${PROD}${route}`, `${route} canonical`);
            const alternates = Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([\w-]+)" href="(.*?)"/g)].map((match) => [match[1], match[2]]));
            assert.deepEqual(alternates, { en: `${PROD}${page.en}`, fr: `${PROD}${page.fr}`, "x-default": `${PROD}${page.en}` }, `${route} alternates`);
            assert.equal(tag(html, /<meta property="og:url" content="(.*?)"/), `${PROD}${route}`, `${route} og:url`);
            assert.equal(tag(html, /<meta property="og:type" content="(.*?)"/), "article");
            assert.match(tag(html, /<meta property="og:image" content="(.*?)"/), /^https:\/\/antoinelaborderie\.com\/static\/og-image\.png\?v=[\w-]+$/);
            assert.ok(!html.includes('name="robots"'), `${route} is indexable`);
            const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])["@graph"];
            assert.equal(graph[0]["@type"], "BreadcrumbList", `${route} breadcrumb`);
            assert.equal(graph[0].itemListElement[1].item, `${PROD}${route}`, `${route} breadcrumb target`);
            assert.equal(graph[1].url ?? graph[1].mainEntityOfPage, `${PROD}${route}`, `${route} structured data`);
          }
        }
        t.note(`${DETAIL_PATHS.length} pages: 200, one h1, title, description, own canonical, alternates, og tags, indexable`);
      },
    },
    {
      id: "detail-links",
      async run(t) {
        for (const page of DETAIL_PAGES) {
          for (const [index, lang] of ["en", "fr"].entries()) {
            const route = page[lang];
            const html = (await t.get(route)).text;
            const article = html.slice(html.indexOf('<article class="detail">'), html.indexOf("</article>"));
            const sections = (article.match(/<section>/g) ?? []).length;
            assert.equal(sections, page.sections ?? 3, `${route} sections`);
            assert.equal(tag(article, /<a class="scene-number" href="(.*?)"/), LOCALES[lang].home, `${route} back link`);
            assert.equal(tag(article, /<a class="button-primary" href="(.*?)"/), `${LOCALES[lang].home}#contact`, `${route} contact link`);
            const related = decode(tag(article, /<a class="text-link" href="(.*?)"/));
            assert.equal(related, page.related[index], `${route} related link`);
            const target = related.split("#")[0] || "/";
            const resolved = await t.get(target);
            assert.equal(resolved.status, 200, `${route} related target ${target}`);
            if (related.includes("#")) assert.ok(resolved.text.includes(`id="${related.split("#")[1]}"`), `${related} exists on its page`);
            assert.equal(tag(html, /<a href="(.*?)" lang="\w+" hreflang="\w+">(?:EN|FR)<\/a>/), page[lang === "en" ? "fr" : "en"], `${route} language switch`);
            if (page.sections === 5) assert.equal((article.match(/href="https:\/\/github\.com\/alaborderie\//g) ?? []).length, 3, `${route} open source links`);
          }
        }
        for (const [lang, locale] of Object.entries(LOCALES)) {
          const home = (await t.get(locale.home)).text;
          for (const page of DETAIL_PAGES) {
            assert.ok(home.includes(`href="${page[lang]}"`), `${locale.home} links to ${page[lang]}`);
          }
        }
        t.note("each page: back link, contact link, related link that resolves, language switch to its twin; each home page links all 14 of its detail pages");
      },
    },
    {
      id: "detail-navigation",
      async run(t) {
        const page = await t.page();
        await page.open("/");
        await page.locator('#services a.text-link[href="/devex-audit"]').click();
        await t.until(() => pathOf(page) === "/devex-audit", "the audit page from the service card");
        assert.equal(await page.locator("h1").count(), 1);
        await t.shot(page, "audit-en");
        await page.getByRole("navigation", { name: LOCALES.en.nav }).getByRole("link", { name: "FR", exact: true }).click();
        await t.until(() => pathOf(page) === "/fr/audit-devex", "the French audit page");
        await page.locator(".detail .actions a.text-link").click();
        await t.until(() => pathOf(page) === "/fr/realisations/hellowork", "the related case study");
        await page.locator(".detail .button-primary").click();
        await t.until(() => pathOf(page) === "/fr" && new URL(page.url()).hash === "#contact", "the French contact section");
        await page.locator("#guides a").first().click();
        await t.until(() => pathOf(page) === "/fr/guides/cout-integration-ia", "the first French guide");
        t.note("/ -> /devex-audit -> /fr/audit-devex -> /fr/realisations/hellowork -> /fr#contact -> /fr/guides/cout-integration-ia");
      },
    },
  ],
};

const DEMO = {
  en: { exit: "Exit demo", back: "Back to site" },
  fr: { exit: "Quitter la démo", back: "Retour au site" },
};

// The demo is a dialog on the home pages. Under reduced motion it starts paused
// and each chapter shows its finished state, so a check can step through it.
async function openDemo(t, lang, options = {}) {
  const page = await t.page({ reducedMotion: "reduce", ...options });
  await page.open(LOCALES[lang].home);
  const dialog = page.locator("#production-demo");
  const press = (name) => dialog.locator(`[data-do="${name}"]`).click();
  const step = () => dialog.getAttribute("data-step").then(Number);
  const stage = dialog.locator(".show-stage");
  await page.locator(".launch").waitFor({ state: "visible" });
  return { page, dialog, press, step, stage, launch: page.locator(".launch") };
}

const launchHasFocus = (launch) => launch.evaluate((element) => document.activeElement === element);

const demo = {
  id: "demo",
  checks: [
    {
      id: "demo-launch-and-exit",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const { page, dialog, press, step, launch } = await openDemo(t, lang);
          assert.match(await launch.innerText(), lang === "en" ? /Push to prod/ : /Push to prod/);
          assert.equal(await launch.getAttribute("aria-controls"), "production-demo");
          await launch.click();
          await dialog.waitFor({ state: "visible" });
          assert.equal(await step(), 0);
          assert.ok(await dialog.evaluate((element) => element.matches(":modal")), "the demo is modal");
          assert.ok(await dialog.locator(".show-tag").isVisible(), "the simulation label is shown");
          await t.shot(page, `${lang}-open`);
          await page.keyboard.press("Escape");
          await dialog.waitFor({ state: "hidden" });
          assert.ok(await launchHasFocus(launch), "Escape returns focus to the launch button");
          await launch.click();
          await dialog.locator(".show-bar").getByRole("button", { name: DEMO[lang].exit }).click();
          await dialog.waitFor({ state: "hidden" });
          assert.ok(await launchHasFocus(launch), "the exit button returns focus to the launch button");
          await launch.click();
          await press("skip");
          assert.equal(await step(), 8);
          assert.ok(await dialog.locator(".back-to-site").isVisible(), "the last chapter offers a return");
          assert.ok(await dialog.locator('[data-do="skip"]').isHidden(), "the skip button is gone on the last chapter");
          await dialog.locator(".back-to-site").click();
          await dialog.waitFor({ state: "hidden" });
          assert.ok(await launchHasFocus(launch));
          assert.equal(pathOf(page), locale.home);
          assert.deepEqual(page.seen.errors, []);
          t.note(`${lang}: open, Escape, exit button, skip then "${DEMO[lang].back}": the dialog closes, focus returns to the launch button, the address does not change`);
        });
      },
    },
    {
      id: "demo-chapters",
      async run(t) {
        await eachLocale(async (lang) => {
          const { page, dialog, press, step, stage } = await openDemo(t, lang);
          await page.locator(".launch").click();
          await dialog.waitFor({ state: "visible" });
          assert.ok(await dialog.locator('[data-do="previous"]').isDisabled(), "no chapter before the first");
          await press("build");
          const clocks = [];
          for (let index = 1; index <= 8; index += 1) {
            if (index > 1) await press("next");
            assert.equal(await step(), index);
            assert.match(await dialog.locator(".show-kicker").innerText(), new RegExp(`^0${index + 1}\\s*/\\s*09`), `chapter ${index + 1} of 9`);
            const clock = await dialog.locator(".show-clock output").innerText();
            assert.match(clock, /^\+\d\d:\d\d$/);
            clocks.push(clock);
            const text = await stage.innerText();
            if (index === 3) assert.match(text, /push relay-api:1\.0/);
            if (index === 4) {
              assert.equal(await dialog.locator(".app-window").getAttribute("data-version"), "1.0");
              assert.equal(await dialog.locator(".route-map").count(), 0, "release 1.0 has no route map");
            }
            if (index === 5) assert.match(text, /Jira · REL-42/);
            if (index === 6) {
              assert.ok(await dialog.locator(".route-map").isVisible(), "REL-42 adds the route map");
              assert.equal(await dialog.locator(".filters").count(), 0);
            }
            if (index === 7) assert.ok(await dialog.locator(".filters").isVisible(), "REL-43 adds the filters");
            if (index >= 6 && index <= 7) assert.equal(await dialog.locator('.job:not([data-status="done"])').count(), 0, "reduced motion shows every job done");
          }
          assert.deepEqual([...clocks].sort(), clocks, "the simulated clock only moves forward");
          assert.equal(await dialog.locator(".app-window").getAttribute("data-version"), "1.2");
          assert.ok(await dialog.locator('[data-do="next"]').isDisabled(), "no chapter after the last");
          assert.equal(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth), 0, "no horizontal overflow");
          await t.shot(page, `${lang}-result`);
          await press("previous");
          assert.equal(await step(), 7);
          t.note(`${lang}: nine chapters, clock ${clocks.join(" ")}, releases 1.0, 1.1 and 1.2`);
        });
      },
    },
    {
      id: "demo-configuration",
      async run(t) {
        for (const [lang, existing] of [["en", false], ["fr", true]]) {
          const { page, dialog, press, step, stage } = await openDemo(t, lang);
          await page.locator(".launch").click();
          await dialog.waitFor({ state: "visible" });
          assert.equal(await dialog.locator("select").inputValue(), "new", "a new namespace is the default");
          assert.ok(await dialog.locator("[name=db]").isChecked() && await dialog.locator("[name=kafka]").isChecked(), "PostgreSQL and Kafka are on by default");
          if (existing) {
            await dialog.locator("select").selectOption("existing");
            await dialog.locator("[name=kafka]").uncheck();
            await dialog.locator("[name=db]").uncheck();
          }
          await press("build");
          assert.equal((await stage.innerText()).includes("ParcelConsumer"), !existing);
          assert.equal((await stage.innerText()).includes("ParcelDb"), !existing);
          await press("next");
          assert.match(await stage.innerText(), existing ? /logistics/ : /relay-prod/);
          await press("next");
          const pipeline = await stage.innerText();
          assert.match(pipeline, existing ? /use logistics/ : /create relay-prod/);
          assert.equal(pipeline.includes("PostgreSQL"), !existing);
          assert.equal(pipeline.includes("Kafka"), !existing);
          assert.match(pipeline, /push relay-api:1\.0/);
          assert.equal(await step(), 3);
          t.note(`${lang}: ${existing ? "existing namespace, no database, no Kafka" : "new namespace, database and Kafka"} -> the generated files and the pipeline follow the choice`);
        }
      },
    },
    {
      id: "demo-tracker",
      async run(t) {
        await eachLocale(async (lang) => {
          const { page, dialog, press, step } = await openDemo(t, lang);
          await page.locator(".launch").click();
          await press("skip");
          assert.equal(await step(), 8);
          assert.equal(await dialog.locator(".shipment").count(), 3);
          const route = dialog.locator(".route-map strong");
          assert.match(await route.innerText(), /Paris/);
          await dialog.locator('[data-filter="delivered"]').click();
          assert.equal(await dialog.locator(".shipment").count(), 1);
          assert.match(await route.innerText(), /Lyon/);
          assert.equal(await dialog.locator('[data-filter="delivered"]').getAttribute("aria-pressed"), "true");
          await dialog.locator('[data-filter="moving"]').click();
          assert.equal(await dialog.locator(".shipment").count(), 2);
          await dialog.locator('[data-filter="all"]').click();
          await dialog.locator('[data-parcel="2"]').click();
          assert.match(await route.innerText(), /Nantes/);
          await t.shot(page, `${lang}-tracker`);
          await press("replay");
          assert.equal(await step(), 0);
          await press("skip");
          assert.equal(await dialog.locator(".shipment").count(), 3, "a replayed run ends on the full tracker");
          t.note(`${lang}: filters delivered 1, moving 2, all 3; the route follows the parcel; replay restarts at chapter 1`);
        });
      },
    },
    {
      id: "demo-mobile-exit",
      async run(t) {
        for (const [lang, width] of [["fr", 320], ["en", 390]]) {
          const locale = LOCALES[lang];
          const { page, dialog, launch } = await openDemo(t, lang, { viewport: { width, height: 640 }, isMobile: true, hasTouch: true });
          for (const last of [false, true]) {
            await launch.tap();
            if (last) await dialog.locator('[data-do="skip"]').tap();
            const name = last ? DEMO[lang].back : DEMO[lang].exit;
            const button = dialog.getByRole("button", { name, exact: true });
            assert.ok(await button.isVisible(), name);
            assert.ok(await dialog.locator(".show-tag").isVisible(), "the simulation label stays next to the exit control");
            const box = await button.boundingBox();
            assert.ok(box.height >= 44 && box.y >= 0 && box.y + box.height <= 640, `${name} is a 44px target on screen`);
            assert.ok(box.x >= 0 && box.x + box.width <= width, `${name} fits the ${width}px width`);
            await button.tap();
            await dialog.waitFor({ state: "hidden" });
            assert.ok(await launchHasFocus(launch));
            assert.equal(page.url(), `${new URL(page.url()).origin}${locale.home}`);
          }
          await launch.tap();
          await dialog.locator("[name=db]").uncheck();
          await dialog.locator('[data-do="skip"]').tap();
          await dialog.locator('[data-do="contact"]').tap();
          await dialog.waitFor({ state: "hidden" });
          await scrollSettled(t, page);
          assert.ok(await page.locator("#brief textarea").evaluate((element) => {
            const box = element.getBoundingClientRect();
            return document.activeElement === element && box.top >= 0 && box.bottom <= innerHeight;
          }), "the enquiry field is focused and in view");
          await t.shot(page, `${lang}-contact`);
          t.note(`${lang} at ${width}x640 with touch: exit and return controls are 44px targets on screen, and the contact exit lands on the focused enquiry field`);
        }
      },
    },
    {
      id: "demo-offline",
      async run(t) {
        const { page, dialog, press, step, launch } = await openDemo(t, "en");
        const requests = [];
        page.on("request", (request) => requests.push(request.url()));
        const siteOnly = () => requests.filter((url) => !new URL(url).hostname.endsWith("posthog.com"));
        await page.context().setOffline(true);
        await launch.click();
        await press("build");
        for (let index = 2; index <= 8; index += 1) await press("next");
        assert.equal(await step(), 8);
        await dialog.locator('[data-filter="delivered"]').click();
        await press("replay");
        await press("skip");
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        assert.deepEqual(siteOnly(), [], "the demo makes no request (the page's own PostHog calls, answered by the driver, are not the demo's)");
        assert.deepEqual(page.seen.errors, []);
        t.note("offline after load: the whole demo runs with no request and no script error");
      },
    },
    {
      id: "demo-playback",
      async run(t) {
        const { page, dialog, step, launch } = await openDemo(t, "en", { reducedMotion: "no-preference" });
        await launch.click();
        await dialog.waitFor({ state: "visible" });
        const toggle = dialog.locator('[data-do="toggle"]');
        await t.until(async () => (await toggle.getAttribute("aria-label")) === "Pause", "the demo to play on its own");
        await t.until(async () => (await step()) >= 1, "the demo to reach its second chapter without a click", 20000);
        await toggle.click();
        assert.equal(await toggle.getAttribute("aria-label"), "Play");
        const held = await step();
        await page.waitForTimeout(2500);
        assert.equal(await step(), held, "a paused demo stays on its chapter");
        await t.shot(page, "paused");
        await toggle.click();
        assert.equal(await toggle.getAttribute("aria-label"), "Pause");
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        t.note(`autoplay reached chapter ${held + 1}, pause held it, Escape closed it`);
      },
    },
  ],
};

const enquiry = {
  id: "enquiry",
  checks: [
    {
      id: "brief-form",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page();
          await page.open(locale.home);
          const form = page.locator("form#brief");
          await form.waitFor({ state: "visible" });
          for (const field of ["project", "budget", "deadline"]) assert.equal(await form.locator(`[name=${field}]`).count(), 1, field);
          assert.equal(await form.locator("textarea[name=project]").getAttribute("required"), "");
          const booking = page.locator("a.booking");
          if (await booking.count()) {
            assert.match(await booking.getAttribute("href"), /^https:\/\/calendly\.com\/[\w-]+(\/[\w-]+)*$/);
            assert.equal(await form.locator("[name=slot]").count(), 0, "a booking link replaces the time proposal");
            t.note(`${lang}: booking link ${await booking.getAttribute("href")}`);
          } else {
            assert.equal(await form.locator("input[type=datetime-local][name=slot]").count(), 1, "without a booking link the form proposes a time");
            t.note(`${lang}: no booking link, the form proposes a time`);
          }
          const mailto = page.locator('a.final-primary[href^="mailto:"]');
          assert.equal(await mailto.count(), 1, "the plain email link stays");
          await t.shot(page, lang);
        });
        const page = await t.page({ js: false });
        await page.open("/");
        assert.ok(await page.locator("form#brief").isHidden(), "without JavaScript the form stays hidden");
        assert.ok(await page.locator('a.final-primary[href^="mailto:"]').isVisible(), "without JavaScript the email link is the way to write");
      },
    },
    {
      id: "brief-validation",
      async run(t) {
        const page = await t.page();
        await page.open("/");
        await page.evaluate(() => document.querySelector("#brief").addEventListener("submit", () => (window.submitted = true)));
        await page.locator("#brief button[type=submit]").click();
        assert.ok(await page.locator("[name=project]").evaluate((element) => element.validity.valueMissing), "an empty project is refused");
        assert.equal(await page.evaluate(() => window.submitted === true), false, "the form did not submit");
        assert.equal(pathOf(page), "/");
        const slot = page.locator("[name=slot]");
        if (await slot.count()) {
          await page.fill("[name=project]", "A project");
          await slot.fill("2000-01-01T09:00");
          await page.locator("#brief button[type=submit]").click();
          assert.ok(await slot.evaluate((element) => element.validity.rangeUnderflow), "a time in the past is refused");
          assert.equal(await page.evaluate(() => window.submitted === true), false);
        }
        assert.deepEqual(page.seen.errors, []);
      },
    },
    {
      id: "brief-mailto",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page({ timezoneId: "Europe/Paris" });
          await page.open(locale.home);
          const contact = (await page.locator('a.final-primary[href^="mailto:"]').getAttribute("href")).slice("mailto:".length);
          const cdp = await page.context().newCDPSession(page);
          await cdp.send("Page.enable");
          // The lazy portrait loads when the form scrolls into view. Load it before counting requests.
          await page.locator(".profile img").scrollIntoViewIfNeeded();
          await t.until(() => page.locator(".profile img").evaluate((image) => image.complete), "the portrait to load");
          const requests = [];
          page.on("request", (request) => {
            if (!request.url().startsWith("mailto:") && !new URL(request.url()).hostname.endsWith("posthog.com")) requests.push(`${request.method()} ${request.url()} ${request.postData() ?? ""}`);
          });
          const values = { project: "React & IA ? #1", budget: "2 500 €", deadline: "Juin" };
          for (const [name, value] of Object.entries(values)) await page.fill(`[name=${name}]`, value);
          const hasSlot = (await page.locator("[name=slot]").count()) === 1;
          if (hasSlot) await page.fill("[name=slot]", "2099-04-04T15:00");
          const navigation = new Promise((resolve) => cdp.on("Page.frameRequestedNavigation", (event) => event.url.startsWith("mailto:") && resolve(event.url)));
          await page.locator("#brief button[type=submit]").click();
          const email = new URL(await Promise.race([navigation, new Promise((_, reject) => setTimeout(() => reject(new Error("no mailto: navigation")), 5000))]));
          assert.equal(email.pathname, contact, "the draft goes to the address of the page's own email link");
          assert.equal(email.searchParams.get("subject"), lang === "en" ? "Freelance project" : "Projet freelance");
          const body = email.searchParams.get("body");
          for (const value of Object.values(values)) assert.ok(body.includes(value), value);
          assert.ok(body.includes(lang === "en" ? "Deadline · Juin" : "Échéance · Juin"), "the deadline line is labelled in the page's language");
          if (hasSlot) assert.ok(body.includes(lang === "en" ? "Proposed time · 2099-04-04 15:00 (Europe/Paris)" : "Créneau proposé · 2099-04-04 15:00 (Europe/Paris)"), "the time carries its zone");
          assert.equal(pathOf(page), locale.home);
          assert.deepEqual(requests, [], "submitting sends nothing to the site or to any other server");
          assert.equal(page.seen.bodies.some((body) => Object.values(values).some((value) => body.includes(value))), false, "no typed value reaches PostHog");
          assert.deepEqual(page.seen.errors, []);
          t.note(`${lang}: mailto:${email.pathname}?subject=${email.searchParams.get("subject")}, body lines ${body.split("\r\n\r\n").length}, no request sent`);
        });
      },
    },
  ],
};

const legalNotice = {
  id: "legal-notice",
  checks: [
    {
      id: "legal-page",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await indexablePage(t, locale.legal, lang, `${PROD}${locale.legal}`, LEGAL_ALTERNATES);
          for (const id of ["publisher-title", "host-title", "analytics-title"]) {
            assert.ok(await page.locator(`section[aria-labelledby="${id}"] h2#${id}`).isVisible(), `section ${id}`);
          }
          assert.equal(await page.locator('main a[href^="mailto:"]').count(), 1, "a contact address");
          assert.match(await page.locator('section[aria-labelledby="publisher-title"]').innerText(), /SIRET\s+\d{3} \d{3} \d{3} \d{5}/);
          assert.match(await page.locator('section[aria-labelledby="analytics-title"]').innerText(), /PostHog Cloud EU/);
          await t.shot(page, lang);
        });
      },
    },
    {
      id: "legal-navigation",
      async run(t) {
        const page = await t.page();
        await page.open("/");
        const footer = page.getByRole("contentinfo");
        await footer.getByRole("link", { name: LOCALES.en.legalLink }).click();
        await t.until(() => pathOf(page) === "/legal-notice", "the English legal notice");
        await page.getByRole("navigation", { name: LOCALES.en.nav }).getByRole("link", { name: "FR", exact: true }).click();
        await t.until(() => pathOf(page) === "/fr/mentions-legales", "the French legal notice");
        await footer.getByRole("link", { name: LOCALES.fr.homeLink }).click();
        await t.until(() => pathOf(page) === "/fr", "the French home");
        await footer.getByRole("link", { name: LOCALES.fr.legalLink }).click();
        await t.until(() => pathOf(page) === "/fr/mentions-legales", "the French legal notice from the French home");
        await page.getByRole("navigation", { name: LOCALES.fr.nav }).getByRole("link", { name: "EN", exact: true }).click();
        await t.until(() => pathOf(page) === "/legal-notice", "the English legal notice");
        await page.getByRole("navigation", { name: LOCALES.en.nav }).locator("a.brand").click();
        await t.until(() => pathOf(page) === "/", "the English home from the brand link");
        t.note("/ -> /legal-notice -> /fr/mentions-legales -> /fr -> /fr/mentions-legales -> /legal-notice -> /");
      },
    },
  ],
};

const redirects = {
  id: "redirects",
  checks: [
    {
      id: "old-links",
      async run(t) {
        for (const [from, to] of OLD_LINKS) {
          const res = await t.get(from);
          assert.equal(res.status, 308, from);
          assert.equal(res.headers.location, to, from);
        }
      },
    },
    {
      id: "query-kept",
      async run(t) {
        const query = "?utm_source=newsletter&tag=a%2Fb";
        for (const [from, to] of OLD_LINKS) {
          const res = await t.get(`${from}${query}`);
          assert.equal(res.headers.location, `${to}${query}`, from);
        }
      },
    },
    {
      id: "detail-trailing-slash",
      async run(t) {
        const query = "?ref=portfolio";
        for (const path of DETAIL_PATHS) {
          const res = await t.get(`${path}/${query}`);
          assert.equal(res.status, 308, path);
          assert.equal(res.headers.location, `${path}${query}`, path);
        }
        const www = await t.www("/work/peaksys?x=1");
        assert.equal(www.status, 301);
        assert.equal(www.headers.location, `${PROD}/work/peaksys?x=1`);
      },
    },
    {
      id: "www-to-apex",
      async run(t) {
        const res = await t.www("/fr?source=www&lang=fr");
        assert.equal(res.status, 301);
        assert.equal(res.headers.location, `${PROD}/fr?source=www&lang=fr`);
      },
    },
    {
      id: "browser-lands",
      async run(t) {
        const page = await t.page();
        const response = await page.open("/concept-spatial/fr/?utm_source=old-card");
        assert.equal(response.status(), 200);
        assert.equal(`${pathOf(page)}${new URL(page.url()).search}`, "/fr?utm_source=old-card");
        assert.equal(await attribute(page, "html", "lang"), "fr");
      },
    },
  ],
};

const notFound = {
  id: "not-found",
  checks: [
    {
      id: "not-found-page",
      async run(t) {
        for (const [route, lang, locale] of [["/missing", "en", LOCALES.en], ["/fr/missing", "fr", LOCALES.fr]]) {
          const page = await t.page();
          const response = await page.open(route);
          assert.equal(response.status(), 404);
          assert.equal(response.headers()["cache-control"], "no-store");
          assert.equal(await attribute(page, "html", "lang"), lang);
          assert.equal(await attribute(page, 'meta[name="robots"]', "content"), "noindex");
          const text = await page.locator("main").innerText();
          assert.match(text, /Page not found/i);
          assert.match(text, /Page introuvable/i);
          await t.shot(page, lang);
          await page.getByRole("link", { name: locale.backHome }).click();
          await t.until(() => pathOf(page) === locale.home, `the ${lang} home`);
          t.note(`${route}: 404 in ${lang}, "${locale.backHome}" -> ${locale.home}`);
        }
      },
    },
    {
      id: "not-found-other-language",
      async run(t) {
        for (const [route, link, destination] of [["/missing", "Accueil en français", "/fr"], ["/fr/missing", "Home in English", "/"]]) {
          const page = await t.page();
          await page.open(route);
          await page.locator("main").getByRole("link", { name: link }).click();
          await t.until(() => pathOf(page) === destination, `${destination} after "${link}"`);
          t.note(`${route}: "${link}" -> ${destination}`);
        }
      },
    },
    {
      id: "not-found-trimmed-urls",
      async run(t) {
        for (const [route, lang] of [["/work", "en"], ["/work/missing", "en"], ["/guides", "en"], ["/fr/guides", "fr"], ["/fr/realisations", "fr"], ["/fr/guides/missing", "fr"]]) {
          const res = await t.get(route);
          assert.equal(res.status, 404, route);
          assert.equal(res.headers["cache-control"], "no-store", route);
          assert.ok(res.text.includes(`<html lang="${lang}"`), `${route} in ${lang}`);
        }
      },
    },
    {
      id: "not-found-static",
      async run(t) {
        for (const [route, lang] of [["/static/missing.css", "en"], ["/static/fr/missing.css", "fr"]]) {
          const res = await t.get(route);
          assert.equal(res.status, 404);
          assert.equal(res.headers["content-type"], "text/html; charset=utf-8");
          assert.equal(res.headers["cache-control"], "no-store");
          assert.ok(res.text.includes(`<html lang="${lang}"`), `${route} in ${lang}`);
        }
      },
    },
  ],
};

const crawlersAndAssets = {
  id: "crawlers-and-assets",
  checks: [
    {
      id: "robots",
      async run(t) {
        const res = await t.get("/robots.txt");
        assert.equal(res.status, 200);
        assert.equal(res.headers["content-type"], "text/plain; charset=utf-8");
        assert.equal(res.text, `User-agent: *\nAllow: /\nSitemap: ${PROD}/sitemap.xml\n`);
      },
    },
    {
      id: "sitemap",
      async run(t) {
        const res = await t.get("/sitemap.xml");
        assert.equal(res.status, 200);
        assert.equal(res.headers["content-type"], "application/xml; charset=utf-8");
        const entries = res.text.split("<url>").slice(1);
        assert.equal(entries.length, 4 + DETAIL_PATHS.length, "home and legal pages, then every detail page");
        const listed = entries.map((entry) => entry.match(/<loc>(.*?)<\/loc>/)[1].slice(PROD.length));
        assert.deepEqual(listed.sort(), ["/", "/fr", "/legal-notice", "/fr/mentions-legales", ...DETAIL_PATHS].sort(), "the sitemap lists exactly the known pages");
        for (const entry of entries) {
          const loc = entry.match(/<loc>(.*?)<\/loc>/)[1];
          assert.ok(loc.startsWith(PROD), loc);
          assert.match(entry, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
          assert.equal(entry.match(/hreflang="(en|fr|x-default)"/g).length, 3, `${loc} alternates`);
          const page = await t.get(loc.slice(PROD.length) || "/");
          assert.equal(page.status, 200, `${loc} is a real page`);
          assert.ok(page.text.includes(`rel="canonical" href="${loc}"`), `${loc} is its own canonical`);
        }
      },
    },
    {
      id: "favicon",
      async run(t) {
        const res = await t.get("/favicon.ico");
        assert.equal(res.status, 200);
        assert.equal(res.headers["content-type"], "image/svg+xml");
        assert.ok(res.text.startsWith("<svg"));
      },
    },
    {
      id: "static-files",
      async run(t) {
        const dir = path.join(t.root, "static");
        for (const name of fs.readdirSync(dir)) {
          const res = await t.get(`/static/${name}`);
          assert.equal(res.status, 200, name);
          assert.equal(res.headers["cache-control"], name.endsWith(".woff2") ? FONT_CACHE : ASSET_CACHE, name);
          if (t.target !== "prod") assert.ok(res.bytes.equals(fs.readFileSync(path.join(dir, name))), `${name} has the bytes of this checkout`);
        }
        if (t.target === "prod") t.note("byte equality with origin/main is checked by build-and-deploy/live-release");
      },
    },
    {
      id: "compression",
      async run(t) {
        for (const route of ["/", "/static/styles.css"]) {
          for (const encoding of ["br", "gzip"]) {
            const res = await t.get(route, { "accept-encoding": encoding });
            assert.equal(res.headers["content-encoding"], encoding, `${route} ${encoding}`);
            assert.match(res.headers.vary, /accept-encoding/i);
          }
        }
      },
    },
    {
      id: "transport-and-cache-policy",
      async run(t) {
        for (const [route, cache] of [["/", HTML_CACHE], ["/fr", HTML_CACHE], ["/legal-notice", HTML_CACHE], ["/fr/mentions-legales", HTML_CACHE], ["/robots.txt", HTML_CACHE], ["/en", HTML_CACHE], ["/work/peaksys", HTML_CACHE], ["/fr/guides/roi-ia", HTML_CACHE], ["/sitemap.xml", HTML_CACHE], ["/static/styles.css", ASSET_CACHE], ["/static/demo.js", ASSET_CACHE], ["/missing", "no-store"]]) {
          const res = await t.get(route);
          assert.equal(res.headers["strict-transport-security"], HSTS, route);
          assert.equal(res.headers["x-content-type-options"], "nosniff", route);
          assert.equal(res.headers["x-frame-options"], "DENY", route);
          assert.equal(res.headers["referrer-policy"], "strict-origin-when-cross-origin", route);
          assert.equal(res.headers["permissions-policy"], "camera=(), microphone=(), geolocation=()", route);
          assert.match(res.headers["content-security-policy"], /frame-ancestors 'none'/, route);
          assert.match(res.headers["content-security-policy"], /object-src 'none'/, route);
          assert.equal(res.headers["cache-control"], cache, route);
        }
      },
    },
  ],
};

const analytics = {
  id: "analytics",
  checks: [
    {
      id: "analytics-on-home",
      async run(t) {
        await eachLocale(async (lang, locale) => {
          const page = await t.page();
          await page.open(locale.home);
          await sdkLoaded(t, page);
          const config = await page.evaluate(() => {
            const { api_host, defaults, cookieless_mode, person_profiles, autocapture, capture_heatmaps, capture_dead_clicks, capture_performance, capture_exceptions, disable_session_recording, disable_surveys } = window.posthog.config;
            return { api_host, defaults, cookieless_mode, person_profiles, autocapture, capture_heatmaps, capture_dead_clicks, capture_performance, capture_exceptions, disable_session_recording, disable_surveys };
          });
          assert.deepEqual(config, {
            api_host: "https://eu.i.posthog.com",
            defaults: "2026-08-30",
            cookieless_mode: "always",
            person_profiles: "never",
            autocapture: false,
            capture_heatmaps: false,
            capture_dead_clicks: false,
            capture_performance: false,
            capture_exceptions: false,
            disable_session_recording: true,
            disable_surveys: true,
          });
          await t.until(() => page.seen.events.includes("$pageview"), "a $pageview event posted to eu.i.posthog.com (answered by the driver)", 20000);
          assert.deepEqual(page.seen.events, ["$pageview"], "one page view and no other event on load");
          t.note(`${lang}: SDK loaded; requests: ${[...new Set(page.seen.analytics)].join(", ")}; events: ${page.seen.events.join(", ")}`);
        });
      },
    },
    {
      id: "analytics-on-detail-pages",
      async run(t) {
        for (const route of ["/work/hellowork", "/fr/guides/roi-ia", "/experience"]) {
          const page = await t.page();
          await page.open(route);
          await sdkLoaded(t, page);
          assert.equal(await page.evaluate(() => window.posthog.config.cookieless_mode), "always");
          await t.until(() => page.seen.events.includes("$pageview"), "a $pageview event", 20000);
          assert.deepEqual(page.seen.events, ["$pageview"], `${route}: one page view and no other event on load`);
          t.note(`${route}: SDK loaded, events: ${page.seen.events.join(", ")}`);
        }
      },
    },
    {
      id: "analytics-events",
      async run(t) {
        const page = await t.page({ reducedMotion: "reduce" });
        await page.open("/");
        await sdkLoaded(t, page);
        await t.until(() => page.seen.events.includes("$pageview"), "a $pageview event", 20000);
        const named = () => page.seen.events.filter((event) => event !== "$pageview");
        await page.locator(".launch").click();
        await page.keyboard.press("Escape");
        await t.until(() => named().includes("demo_exited"), "demo_started and demo_exited", 20000);
        await page.locator(".launch").click();
        await page.locator('#production-demo [data-do="skip"]').click();
        await page.locator('#production-demo [data-do="contact"]').click();
        await t.until(() => named().includes("demo_contact_clicked"), "demo_contact_clicked", 20000);
        await page.fill("[name=project]", "A secret project name");
        await page.context().newCDPSession(page).then((cdp) => cdp.send("Page.enable"));
        await page.locator("#brief button[type=submit]").click();
        await t.until(() => named().includes("email_prepared"), "email_prepared", 20000);
        const names = named();
        assert.deepEqual(names, ["demo_started", "demo_exited", "demo_started", "demo_skipped", "demo_result_viewed", "demo_contact_clicked", "contact_opened", "email_prepared"]);
        assert.equal(page.seen.bodies.some((body) => body.includes("A secret project name")), false, "no form value reaches PostHog");
        t.note(`events posted: ${names.join(", ")}`);
      },
    },
    {
      id: "analytics-writes-no-storage",
      async run(t) {
        const page = await t.page();
        await page.open("/");
        await sdkLoaded(t, page);
        await t.until(() => page.seen.events.includes("$pageview"), "a $pageview event", 20000);
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(1000);
        const storage = await page.evaluate(() => ({ cookie: document.cookie, local: Object.keys(localStorage), session: Object.keys(sessionStorage) }));
        assert.deepEqual(storage, { cookie: "", local: [], session: [] });
        assert.deepEqual(await page.context().cookies(), []);
      },
    },
    {
      id: "analytics-absent-elsewhere",
      async run(t) {
        for (const route of ["/legal-notice", "/fr/mentions-legales", "/missing", "/fr/missing"]) {
          const page = await t.page();
          await page.open(route);
          await page.waitForLoadState("networkidle");
          assert.deepEqual(page.seen.analytics, [], `${route} contacts PostHog`);
          assert.equal(await page.evaluate(() => typeof window.posthog), "undefined", route);
        }
      },
    },
  ],
};

const buildAndDeploy = {
  id: "build-and-deploy",
  checks: [
    {
      id: "ci-checks",
      targets: ["local"],
      async run(t) {
        for (const [cmd, ...args] of [["cargo", "fmt", "--", "--check"], ["cargo", "clippy", "--", "-D", "warnings"], ["cargo", "test"], ["cargo", "build", "--release"], ["npm", "test"]]) {
          const res = t.run(cmd, args);
          assert.equal(res.code, 0, `${cmd} ${args.join(" ")}\n${res.out.split("\n").slice(-10).join("\n")}`);
        }
      },
    },
    {
      id: "image-serves",
      targets: ["image"],
      async run(t) {
        for (const route of ["/", "/fr", "/work/peaksys", "/fr/guides/roi-ia", "/static/styles.css", "/static/og-image.png"]) {
          assert.equal((await t.get(route)).status, 200, route);
        }
        for (const file of ["main.js", "demo.js", "demo.css"]) {
          const served = await t.get(`/static/${file}`);
          assert.ok(served.bytes.equals(fs.readFileSync(path.join(t.root, "static", file))), `the image carries static/${file} from this checkout`);
        }
      },
    },
    {
      id: "image-runs-hardened",
      targets: ["image"],
      async run(t) {
        const inspected = JSON.parse(t.run("docker", ["inspect", t.container]).out)[0];
        assert.equal(inspected.Config.User, "app", "the image's runtime USER");
        const id = t.run("docker", ["exec", t.container, "id", "-u"]);
        assert.equal(id.out, "10001", "the server's uid inside the container");
        assert.deepEqual(inspected.Config.Healthcheck?.Test, ["CMD", "/usr/local/bin/antoinelaborderiedotcom", "--healthcheck"], "the image's HEALTHCHECK");
        const health = () => JSON.parse(spawnSync("docker", ["inspect", t.container], { encoding: "utf8" }).stdout)[0].State.Health?.Status;
        await t.until(() => health() === "healthy", "the container to report healthy", 60000);
        const probe = t.run("docker", ["exec", t.container, "/usr/local/bin/antoinelaborderiedotcom", "--healthcheck"]);
        assert.equal(probe.code, 0, `--healthcheck exits 0 against the running server\n${probe.out}`);
        t.note("container runs as app (uid 10001), the HEALTHCHECK reports healthy and --healthcheck exits 0");
      },
    },
    {
      id: "deploy-pipeline",
      targets: ["prod"],
      async run(t) {
        t.run("git", ["fetch", "--quiet", "origin", "main"]);
        const head = t.run("git", ["rev-parse", "origin/main"]).out;
        const listed = t.run("gh", ["run", "list", "--workflow", "rust.yml", "--branch", "main", "--limit", "1", "--json", "databaseId,headSha,status,conclusion"]);
        assert.equal(listed.code, 0, listed.out);
        const [run] = JSON.parse(listed.out);
        assert.equal(run.headSha, head, "the newest rust.yml run on main is for origin/main");
        assert.equal(`${run.status} ${run.conclusion}`, "completed success");
        const jobs = Object.fromEntries(JSON.parse(t.run("gh", ["run", "view", String(run.databaseId), "--json", "jobs"]).out).jobs.map((job) => [job.name, job.conclusion]));
        assert.deepEqual(jobs, { build: "success", fmt: "success", clippy: "success", test: "success", browser: "success", deploy: "success", rollout: "success" });
        t.note(`run ${run.databaseId} for ${head.slice(0, 12)}: ${Object.keys(jobs).join(", ")} all succeeded`);
      },
    },
    {
      id: "live-release",
      targets: ["prod"],
      async run(t) {
        t.run("git", ["fetch", "--quiet", "origin", "main"]);
        for (const file of ["static/styles.css", "static/main.js", "static/demo.js", "static/demo.css"]) {
          const live = await t.get(`/${file}`);
          assert.ok(live.bytes.equals(t.originMain(file)), `${file} differs from origin/main`);
        }
        const source = t.originMain("src/main.rs").toString();
        const constant = (name) => {
          const prefix = `const ${name}: &str = "`;
          const declaration = source.split("\n").find((line) => line.startsWith(prefix));
          assert.ok(declaration, `${name} declaration in origin/main`);
          const value = declaration.slice(prefix.length);
          assert.ok(value.endsWith('";'), `${name} declaration in origin/main`);
          return value.slice(0, -2);
        };
        const homePage = await t.get("/");
        assert.ok(homePage.text.includes(`/static/og-image.png?v=${constant("ASSET_VERSION")}"`), "ASSET_VERSION of origin/main");
        const sitemap = await t.get("/sitemap.xml");
        assert.ok(sitemap.text.includes(`<lastmod>${constant("LAST_MODIFIED")}</lastmod>`), "LAST_MODIFIED of origin/main");
        t.note(`production serves ASSET_VERSION ${constant("ASSET_VERSION")} and LAST_MODIFIED ${constant("LAST_MODIFIED")} from origin/main`);
      },
    },
  ],
};

export const FEATURES = [home, interactions, detailPages, demo, enquiry, legalNotice, redirects, notFound, crawlersAndAssets, analytics, buildAndDeploy];
