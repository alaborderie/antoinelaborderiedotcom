import { once } from "node:events";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { chromium } from "playwright-core";

async function launchSite(t) {
  const server = spawn("cargo", ["run", "--quiet", "--locked"], {
    env: { ...process.env, LISTEN_ADDR: "127.0.0.1:0", POSTHOG_KEY: "phc_test", CALENDLY_URL: "" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => server.kill());
  const output = createInterface({ input: server.stdout });
  const first = await output[Symbol.asyncIterator]().next();
  assert.match(first.value, /^Server running at http:\/\/127\.0\.0\.1:/);
  const base = first.value.split(" ").at(-1);
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  t.after(() => browser.close());

  return { base, browser };
}

async function openHome(t, base, browser, path, options = {}) {
  const page = await browser.newPage(options);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) =>
    route.request().url().startsWith(base + "/") ? route.continue() : route.abort(),
  );
  await page.goto(base + path);
  const reach = (selector) => page.evaluate(
    (selector) => document.querySelector(selector).scrollIntoView({ behavior: "instant" }), selector);
  return { page, errors, reach };
}

test("each mission scene plays by itself once it is on screen", async (t) => {
  const { base, browser } = await launchSite(t);
  await Promise.all([["/", 1280], ["/fr", 390]].map(async ([path, width]) => {
    const { page, errors, reach } = await openHome(t, base, browser, path, {
      viewport: { width, height: 800 }, reducedMotion: "no-preference",
    });
    const replies = page.locator(".lines li");
    await page.waitForTimeout(600);
    assert.equal(await replies.count(), 0, "the interview waits for the visitor");

    await reach(".card");
    await page.waitForFunction(() =>
      [...document.querySelectorAll("[data-progress]")].map((e) => e.textContent.replace(/\s/g, "")).join() === (document.documentElement.lang === "fr" ? "2%,Terminé" : "2%,Done"));

    await reach(".talk");
    await page.waitForFunction(() => document.querySelectorAll(".lines li").length >= 2, null, { timeout: 8000 });
    await reach("#top");
    await page.waitForTimeout(400);
    const words = await page.locator(".lines .said").count();
    await page.waitForTimeout(600);
    assert.equal(await page.locator(".lines .said").count(), words, "the interview stops off screen");

    await reach(".pack");
    await page.waitForFunction(() => document.querySelector(".flow li:last-child [aria-current]"), null, { timeout: 15000 });
    assert.deepEqual(errors, []);
    await page.close();
  }));
});

test("reduced motion shows every scene in its final state", async (t) => {
  const { base, browser } = await launchSite(t);
  const { page, reach } = await openHome(t, base, browser, "/fr", { reducedMotion: "reduce" });
  assert.equal(await page.locator(".lines li").count(), 7);
  assert.equal(await page.locator(".flow li:last-child [aria-current]").count(), 1);
  await reach(".card");
  await page.locator("[data-progress]", { hasText: "Terminé" }).waitFor();
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation).length), 0);
});

test("the portal graph opens each element without overlapping labels", async (t) => {
  const { base, browser } = await launchSite(t);
  for (const width of [320, 390, 1280]) {
    const { page, reach } = await openHome(t, base, browser, "/fr", {
      viewport: { width, height: 800 }, reducedMotion: "reduce",
    });
    await reach(".graph");
    await page.locator(".node.main", { hasText: "Backstage" }).click();
    assert.equal(await page.locator(".card h3").innerText(), "Backstage");
    await page.locator(".linked button", { hasText: "Droits d’accès" }).click();
    assert.equal(await page.locator(".card h3").innerText(), "Droits d’accès");
    assert.equal(await page.locator('.node[aria-pressed="true"]').innerText(), "Droits d’accès");
    const overlaps = await page.locator(".node:not(.off)").evaluateAll((nodes) => {
      const boxes = nodes.map((node) => node.getBoundingClientRect());
      return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) =>
        a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)).length;
    });
    assert.equal(overlaps, 0, `${width}px`);
    await page.close();
  }
});

test("the bag follows the chosen step and region", async (t) => {
  const { base, browser } = await launchSite(t);
  const { page } = await openHome(t, base, browser, "/fr", { reducedMotion: "reduce" });
  const name = page.locator("#name .pack-name");
  await page.locator(".flow button").nth(1).click();
  assert.equal(await page.locator(".flow [aria-current]").innerText().then((text) => text.replace(/\s+/g, " ")), "Design En cours");
  assert.equal(await name.textContent(), "Chien senior");
  await page.locator(".regions button", { hasText: "États-Unis" }).click();
  assert.equal(await name.textContent(), "Senior dog");
  assert.match(await page.locator(".flow [aria-current]").innerText(), /Textes légaux/);
});

test("the video contacts YouTube only on request and closes with Escape", async (t) => {
  const { base, browser } = await launchSite(t);
  for (const path of ["/", "/fr"]) {
    const { page } = await openHome(t, base, browser, path, { reducedMotion: "reduce" });
    const youtube = [];
    page.on("request", (request) => { if (new URL(request.url()).hostname.includes("youtube")) youtube.push(request.url()); });
    await page.waitForTimeout(300);
    assert.deepEqual(youtube, []);
    await page.locator(".results .over").click();
    await page.locator("dialog.video[open]").waitFor();
    await page.waitForFunction(() => document.querySelector(".video iframe"));
    assert.match(await page.locator(".video iframe").getAttribute("src"), /^https:\/\/www\.youtube-nocookie\.com\/embed\/SiMHTK15Pik\?/);
    await page.keyboard.press("Escape");
    await page.locator(".video").waitFor({ state: "detached" });
    // AZERTY digits need Shift, released between two keys.
    for (const digit of "9000") await page.keyboard.press(`Shift+${digit}`);
    await page.locator("dialog.video[open]").waitFor();
    assert.ok(youtube.length > 0 && youtube.every((url) => url.startsWith("https://www.youtube-nocookie.com/")));
    await page.close();
  }
});

test("mobile contact fields keep their margins and footer links stay reachable", async (t) => {
  const { base, browser } = await launchSite(t);
  // Resizing a scrolled mobile page can update vw margins between measurements.
  for (const width of [320, 390, 430]) {
    const page = await browser.newPage({
      viewport: { width, height: 812 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
    });
    await page.route("**/*", (route) =>
      route.request().url().startsWith(base + "/") ? route.continue() : route.abort(),
    );
    for (const home of ["/", "/fr"]) {
      await page.goto(base + home);
      await page.evaluate(() => document.fonts.ready);
      const context = `${home} at ${width}px`;
      const form = await page.locator("#brief").boundingBox();
      assert.ok(Math.abs(form.x * 2 + form.width - width) < 1, `form centered: ${context}`);
      const project = await page.locator("[name=project]").boundingBox();
      const slot = await page.locator("[name=slot]").boundingBox();
      assert.equal(slot.x, project.x, context);
      assert.equal(slot.width, project.width, context);

      const backToTop = page.locator('.concept-footer a[href="#top"]');
      await backToTop.scrollIntoViewIfNeeded();
      assert.ok(await backToTop.evaluate((link) => {
        const { left, top, height } = link.getBoundingClientRect();
        return document.elementFromPoint(left + 2, top + height / 2) === link;
      }), `footer link unobstructed: ${context}`);
    }
    await page.close();
  }
});

test("mobile project enquiries on the rendered site", async (t) => {
  const { base, browser } = await launchSite(t);
  for (const [home, study] of [["/fr", "/fr/realisations/peaksys"], ["/", "/work/peaksys"]]) {
    const page = await browser.newPage({
      viewport: { width: 375, height: 812 },
      reducedMotion: "reduce",
      timezoneId: "Europe/Paris",
    });
    await page.route("**/*", (route) => {
      if (route.request().url().startsWith(base + "/")) return route.continue();
      return route.abort();
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + home);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator("#peaksys .text-link").click();
    assert.equal(page.url(), base + study);
    await page.locator(".detail .button-primary").click();
    assert.equal(page.url(), base + home + "#contact");
    await page.evaluate(() => {
      window.events = [];
      window.posthog.capture = (...args) => window.events.push(args);
    });

    await page.locator(".nav-cta").click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.enable");
    await page.fill("[name=project]", "React & IA ? #1");
    await page.fill("[name=budget]", "2 500 €");
    await page.fill("[name=deadline]", "Juin");
    await page.fill("[name=slot]", "2099-04-04T15:00");
    const [[request]] = await Promise.all([
      once(cdp, "Page.frameRequestedNavigation", { signal: AbortSignal.timeout(5000) }),
      page.locator("#brief button").click(),
    ]);
    const email = new URL(request.url);
    assert.equal(email.protocol, "mailto:");
    assert.equal(email.pathname, "antoine.laborderie@gmail.com");
    const message = email.searchParams.get("body");
    for (const value of ["React & IA ? #1", "2 500 €", "Juin", "2099-04-04 15:00", "Europe/Paris"]) {
      assert.ok(message.includes(value), value);
    }
    assert.deepEqual(await page.evaluate(() => window.events), [["contact_opened"], ["email_prepared"]]);
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test("the hero leads to each mission and every offer is a full-row link", async (t) => {
  const { base, browser } = await launchSite(t);
  for (const path of ["/", "/fr"]) {
    const { page } = await openHome(t, base, browser, path, { reducedMotion: "reduce" });
    for (const id of ["peaksys", "hellowork", "royalcanin"]) {
      await page.locator(`.facts a[href="#${id}"]`).click();
      await page.waitForFunction((id) => Math.abs(document.getElementById(id).getBoundingClientRect().top) < 40, id);
    }
    const offers = page.locator("#services .row");
    assert.equal(await offers.count(), 6);
    const target = await offers.nth(4).evaluate((a) => a.href);
    await offers.nth(4).click({ position: { x: 600, y: 10 } });
    assert.equal(page.url(), target);
    await page.close();
  }
});

test("the missions and services stay readable without JavaScript", async (t) => {
  const { base, browser } = await launchSite(t);
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 720 } });
  await page.goto(base + "/fr");
  assert.equal(await page.locator("#services .row:visible").count(), 6);
  assert.equal(await page.locator(".portal-list li:visible").count(), 16);
  assert.equal(await page.locator(".lines li:visible").count(), 7);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test("phones keep every section link, from the home and the other pages", async (t) => {
  const { base, browser } = await launchSite(t);
  for (const width of [320, 390, 768]) {
    const page = await browser.newPage({
      viewport: { width, height: 812 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
    });
    await page.route("https://**", (route) => route.abort());
    for (const path of ["/", "/fr", "/devex-audit", "/fr/audit-devex", "/legal-notice", "/fr/missing"]) {
      for (const id of ["projects", "services", "guides", "faq"]) {
        const context = `${path} #${id} at ${width}px`;
        await page.goto(base + path);
        const link = page.locator(`.concept-nav-links a[href$="#${id}"]`);
        const box = await link.boundingBox();
        assert.ok(box.height >= 44 && box.width >= 44 && box.x >= 0 && box.x + box.width <= width, context);
        await link.tap();
        await page.waitForURL(`${base}${path.startsWith("/fr") ? "/fr" : "/"}#${id}`);
        await page.waitForFunction((id) => {
          const nav = document.querySelector(".concept-nav").getBoundingClientRect().bottom;
          const heading = document.querySelector(`#${id} h2`).getBoundingClientRect().top;
          return heading >= nav && heading < innerHeight;
        }, id, { timeout: 5000 });
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path);
    }
    await page.close();
  }
});
