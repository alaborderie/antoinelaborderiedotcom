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

test("the workflow respects pause, visibility and changes to reduced motion", async (t) => {
  const { base, browser } = await launchSite(t);
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  await page.route("**/*", (route) =>
    route.request().url().startsWith(base + "/") ? route.continue() : route.abort(),
  );
  await page.goto(base + "/fr");
  const button = page.locator(".playback");
  const counts = () => page.locator(".flow b").allInnerTexts();
  const waitForPlayback = async (running) => {
    // The observers and the last frame need a moment after each change.
    await page.waitForTimeout(150);
    const before = await counts();
    await page.waitForTimeout(400);
    assert.equal(String(await counts()) !== String(before), running);
  };

  await page.locator(".automation canvas").click({ position: { x: 5, y: 5 } });
  await waitForPlayback(true);
  await button.focus();
  await page.keyboard.press("Space");
  await waitForPlayback(false);
  assert.equal(await button.getAttribute("aria-pressed"), "true");
  // Every square is in one of the steps or still waiting for the change.
  const total = (await counts()).reduce((sum, count) => sum + Number(count.replace(/\D/g, "")), 0);
  assert.ok(total > 0 && total <= 9000, String(total));
  await button.click();
  await waitForPlayback(true);
  await page.evaluate(() => document.querySelector("#scene-peaksys").scrollIntoView({ behavior: "instant" }));
  await waitForPlayback(false);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await waitForPlayback(true);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await button.waitFor({ state: "hidden" });
  await waitForPlayback(false);
  assert.ok((await counts()).every((count) => Number(count.replace(/\D/g, "")) > 0), "the still image shows every step");
  assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a instanceof CSSAnimation).length), 0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await waitForPlayback(true);
});

test("mobile project cards and contact fields keep their margins and footer links stay reachable", async (t) => {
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
      await page.locator(".work-scene details").evaluateAll((items) => {
        for (const item of items) item.open = true;
      });
      const context = `${home} at ${width}px`;
      const form = await page.locator("#brief").boundingBox();
      assert.ok(Math.abs(form.x * 2 + form.width - width) < 1, `form centered: ${context}`);
      const card = await page.locator("#scene-peaksys").boundingBox();
      assert.ok(Math.abs(card.x + card.width - form.x - form.width) < 1, `card right edge: ${context}`);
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
    assert.ok(await page.locator(".automation").isVisible());
    assert.ok(await page.locator(".playback").isHidden());
    await page.locator(".featured a").click();
    await page.locator("#scene-peaksys .text-link").click();
    assert.equal(page.url(), base + study);
    await page.locator(".detail .button-primary").click();
    assert.equal(page.url(), base + home + "#contact");
    await page.evaluate(() => {
      window.events = [];
      window.posthog.capture = (...args) => window.events.push(args);
    });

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
    assert.deepEqual(await page.evaluate(() => window.events), [["email_prepared"]]);
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test("Push to prod builds only the requested resources and releases two usable features", async (t) => {
  const { base, browser } = await launchSite(t);
  for (const [home, width] of [["/fr", 390], ["/", 1280]]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) =>
      route.request().url().startsWith(base + "/") ? route.continue() : route.abort(),
    );
    await page.goto(base + home);
    const requests = [];
    page.on("request", (req) => requests.push(req.url()));
    const dialog = page.locator("#production-demo");
    const action = (name) => dialog.locator(`[data-do="${name}"]`).click();
    const stage = dialog.locator(".show-stage");
    const next = () => action("next");

    await page.locator(".launch").click();
    assert.ok(await dialog.isVisible());
    assert.match(await stage.innerText(), /Create a .NET app/);
    const existing = home === "/fr";
    if (existing) {
      await dialog.locator("select").selectOption("existing");
      await dialog.locator("[name=kafka]").uncheck();
      await dialog.locator("[name=db]").uncheck();
    }
    await action("build");
    assert.equal((await stage.innerText()).includes("ParcelConsumer"), !existing);
    assert.equal((await stage.innerText()).includes("ParcelDb"), !existing);
    await next();
    assert.match(await stage.innerText(), existing ? /logistics/ : /relay-prod/);
    await next();
    const pipeline = await stage.innerText();
    assert.match(pipeline, existing ? /use logistics/ : /create relay-prod/);
    assert.equal(pipeline.includes("PostgreSQL"), !existing);
    assert.equal(pipeline.includes("Kafka"), !existing);
    assert.match(pipeline, /push relay-api:1.0/);
    await next();
    assert.equal(await dialog.locator(".route-map").count(), 0);
    await next();
    assert.match(await stage.innerText(), /Jira · REL-42/);
    await next();
    assert.ok(await dialog.locator(".route-map").isVisible());
    assert.equal(await dialog.locator(".filters").count(), 0);
    await next();
    assert.ok(await dialog.locator(".filters").isVisible());
    await next();
    assert.equal(await dialog.locator(".app-window").getAttribute("data-version"), "1.2");
    await dialog.locator('[data-filter="delivered"]').click();
    assert.equal(await dialog.locator(".shipment").count(), 1);
    assert.match(await dialog.locator(".route-map strong").innerText(), /Lyon/);
    await dialog.locator('[data-filter="all"]').click();
    await dialog.locator('[data-parcel="2"]').click();
    assert.match(await dialog.locator(".route-map strong").innerText(), /Nantes/);
    assert.equal(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
    await action("toggle");
    await action("skip");
    assert.equal(await dialog.locator(".shipment").count(), 3);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.ok(await page.locator(".launch").evaluate((el) => document.activeElement === el));
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    await page.close();
  }
});

test("mobile visitors can exit the demo at any time without opening contact", async (t) => {
  const { base, browser } = await launchSite(t);
  for (const [home, width, back, exit] of [
    ["/fr", 320, "Retour au site", "Quitter la démo"],
    ["/", 390, "Back to site", "Exit demo"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 640 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
    });
    await page.route("**/*", (route) =>
      route.request().url().startsWith(base + "/") ? route.continue() : route.abort(),
    );
    await page.goto(base + home);
    const dialog = page.locator("#production-demo");
    await page.evaluate(() => {
      window.events = [];
      window.posthog.capture = (...args) => window.events.push(args);
    });
    for (const last of [false, true]) {
      await page.locator(".launch").tap();
      if (last) await dialog.locator('[data-do="skip"]').tap();
      const button = dialog.getByRole("button", { name: last ? back : exit, exact: true });
      assert.ok(await button.isVisible(), last ? back : exit);
      const box = await button.boundingBox();
      assert.ok(box.height >= 44 && box.y >= 0 && box.y + box.height <= 640);
      assert.ok(box.x >= 0 && box.x + box.width <= width);
      await button.tap();
      await dialog.waitFor({ state: "hidden" });
      assert.ok(await page.locator(".launch").evaluate((el) => document.activeElement === el));
      assert.ok(await page.locator(".launch").evaluate((el) => el.getBoundingClientRect().top < innerHeight));
      assert.equal(page.url(), base + home);
    }
    await page.locator(".launch").tap();
    await dialog.locator('[name="db"]').uncheck();
    await dialog.locator('[data-do="skip"]').tap();
    await dialog.locator('[data-do="contact"]').tap();
    await page.waitForFunction(() => window.events.some(([name]) => name === "demo_contact_clicked"));
    assert.ok(await page.locator("#brief textarea").evaluate((el) => {
      const box = el.getBoundingClientRect();
      return document.activeElement === el && box.top >= 0 && box.bottom <= innerHeight;
    }));
    assert.deepEqual(await page.evaluate(() => window.events), [
      ["demo_started"], ["demo_exited"],
      ["demo_started"], ["demo_skipped"], ["demo_result_viewed"], ["demo_exited"],
      ["demo_started"], ["demo_skipped"], ["demo_result_viewed"], ["demo_contact_clicked"], ["contact_opened"],
    ]);
    await page.close();
  }
});

test("mission links work and all six offers are readable at once in both languages", async (t) => {
  const { base, browser } = await launchSite(t);
  for (const home of ["/", "/fr"]) {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.route("https://**", (route) => route.abort());
    await page.goto(base + home);
    const missions = page.locator(".stage-index a");
    assert.equal(await missions.count(), 3);
    for (const mission of await missions.all()) {
      assert.ok(await mission.locator("small").innerText());
      await mission.click();
      await page.locator('.stage-index [aria-current="location"]').filter({
        hasText: await mission.locator("small").innerText(),
      }).waitFor({ timeout: 3000 });
    }
    const links = page.locator(".service-cards article a:visible");
    assert.equal(await links.count(), 6);
    assert.equal(await page.locator(".service-cards article[aria-hidden]").count(), 0);
    const target = await links.nth(4).evaluate((a) => a.href);
    // The whole offer is the link, not only its label.
    await page.locator(".service-cards article").nth(4).click();
    assert.equal(page.url(), target);
    await page.close();
  }
});

test("all service links remain available without JavaScript", async (t) => {
  const { base, browser } = await launchSite(t);
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 720 } });
  await page.goto(base + "/fr");
  assert.equal(await page.locator(".service-cards article a:visible").count(), 6);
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
      for (const id of ["projects", "services", "about", "guides"]) {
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
