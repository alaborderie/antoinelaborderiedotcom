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
  const waitForPlayback = (state) => page.waitForFunction((expected) => {
    const animations = document.querySelector(".automation").getAnimations({ subtree: true });
    return animations.length > 0 && animations.every((a) => a.playState === expected);
  }, state, { timeout: 5000 });

  await waitForPlayback("running");
  await button.focus();
  await page.keyboard.press("Space");
  await waitForPlayback("paused");
  assert.equal(await button.getAttribute("aria-pressed"), "true");
  await button.click();
  await waitForPlayback("running");
  await page.evaluate(() => document.querySelector("#scene-peaksys").scrollIntoView({ behavior: "instant" }));
  await waitForPlayback("paused");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await waitForPlayback("running");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await button.waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a instanceof CSSAnimation).length), 0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await waitForPlayback("running");
  await page.mouse.move(70, 180);
  assert.equal(await page.locator(".pointer-light").count(), 0);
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
    await action("replay");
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

test("mission links and service carousel work in both languages", async (t) => {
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
    const cards = page.locator(".service-cards article");
    const active = page.locator('.service-cards [data-position="0"] a');
    const links = await cards.locator("a").evaluateAll((nodes) => nodes.map((a) => a.href));
    assert.equal(links.length, 6);
    assert.ok(await page.locator(".service-controls .rotation").isHidden());
    await page.locator(".service-controls .previous").click();
    assert.equal(await active.evaluate((a) => a.href), links.at(-1));
    await page.locator(".service-controls .next").click();
    await active.focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await active.evaluate((a) => a.href), links[1]);
    assert.ok(await active.evaluate((a) => a === document.activeElement));
    await page.keyboard.press("ArrowLeft");
    for (const href of links) {
      assert.equal(await active.evaluate((a) => a.href), href);
      const left = await page.locator('[data-position="-1"]').boundingBox();
      const center = await page.locator('[data-position="0"]').boundingBox();
      const right = await page.locator('[data-position="1"]').boundingBox();
      assert.ok(left.x + left.width < center.x && center.x + center.width < right.x);
      await page.locator('[data-position="1"]').click();
    }
    await page.locator(".service-dots button").nth(2).click();
    await active.click();
    assert.equal(page.url(), links[2]);
    await page.close();
  }
});

test("dragging service cards follows the mouse and snaps without opening links", async (t) => {
  const { base, browser } = await launchSite(t);
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.route("https://**", (route) => route.abort());
  await page.goto(base + "/#services");
  const cards = page.locator(".service-cards article");
  const first = cards.first();
  const box = await first.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 120, y, { steps: 6 });
  assert.ok((await first.boundingBox()).x < box.x - 60);
  assert.equal(await first.getAttribute("data-position"), "0");
  await page.mouse.up();
  assert.equal(await cards.nth(1).getAttribute("data-position"), "0");
  assert.equal(page.url(), base + "/#services");

  // Pull the previous card in from the left, then wrap past the first offer.
  const left = await first.boundingBox();
  await page.mouse.move(left.x + left.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 8 });
  await page.mouse.up();
  assert.equal(await first.getAttribute("data-position"), "0");
  await page.mouse.down();
  await page.mouse.move(x + 150, y, { steps: 5 });
  await page.mouse.up();
  assert.equal(await cards.last().getAttribute("data-position"), "0");

  // A short drag springs back. A fresh click must still follow the link.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 20, y);
  await page.mouse.up();
  assert.equal(await cards.last().getAttribute("data-position"), "0");
  assert.equal(page.url(), base + "/#services");
  await page.mouse.click(x, y);
  await page.waitForURL(base + "/full-stack-developer", { timeout: 3000 });
});

test("swiping a mobile service changes cards without opening the link", async (t) => {
  const { base, browser } = await launchSite(t);
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 }, hasTouch: true, reducedMotion: "reduce",
  });
  await page.route("https://**", (route) => route.abort());
  await page.goto(base + "/fr#services");
  const cdp = await page.context().newCDPSession(page);
  const box = await page.locator('[data-position="0"]').boundingBox();
  const y = box.y + box.height / 2;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 280, y }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 160, y }] });
  const first = page.locator(".service-cards article").first();
  assert.ok((await first.boundingBox()).x < box.x - 60);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  assert.equal((await first.boundingBox()).x, box.x);

  for (const [type, x] of [["touchStart", 280], ["touchMove", 160], ["touchMove", 90], ["touchEnd"]]) {
    await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x, y }] : [] });
  }
  assert.equal(page.url(), base + "/fr#services");
  assert.ok(await page.locator(".service-dots button").nth(1).getAttribute("aria-current"));
  await page.touchscreen.tap(180, y);
  await page.waitForURL(base + "/fr/agentic-coding", { timeout: 3000 });
});

test("service rotation pauses on hover and respects the pause control", async (t) => {
  const { base, browser } = await launchSite(t);
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  await page.route("https://**", (route) => route.abort());
  await page.clock.install();
  await page.goto(base + "/#services");
  const first = page.locator(".service-cards article").first();
  await first.hover();
  await page.waitForFunction(() => getComputedStyle(document.querySelector(".service-cards article")).scale > 1);
  await page.clock.fastForward(8000);
  assert.equal(await first.getAttribute("data-position"), "0");
  await page.mouse.move(10, 10);
  await page.clock.fastForward(8000);
  assert.equal(await first.getAttribute("data-position"), "-1");
  await page.locator(".service-controls .rotation").click();
  await page.mouse.move(10, 10);
  await page.clock.fastForward(8000);
  assert.equal(await first.getAttribute("data-position"), "-1");
});

test("all service links remain available without JavaScript", async (t) => {
  const { base, browser } = await launchSite(t);
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 720 } });
  await page.goto(base + "/fr");
  assert.equal(await page.locator(".service-cards article a:visible").count(), 6);
  assert.ok(await page.locator(".service-controls").isHidden());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
