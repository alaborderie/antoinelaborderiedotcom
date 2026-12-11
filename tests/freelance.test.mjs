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
