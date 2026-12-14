// Local preview safety tests. No upstream request and no actual key required.
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = "http://127.0.0.1:4173";
const key = "sb_publishable_" + crypto.randomUUID();
const child = spawn(process.execPath, ["tests/hosted/preview.mjs"], {
  env: { OTCS_STAGING_PUBLISHABLE_KEY: key },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw Error("Preview did not start");
    }),
  ]);
  for (const path of [
    "/.git/config",
    "/tests/hosted/admin.sql",
    "/index-backup.html",
    "/rest/v1/admin_sessions",
    "/functions/v1/other",
  ]) {
    assert([404, 405].includes((await fetch(base + path)).status));
  }
  assert.equal(
    (
      await fetch(base + "/functions/v1/admin-login", {
        method: "POST",
        headers: { origin: "https://foreign.invalid" },
      })
    ).status,
    403,
  );
  assert.equal(
    (await fetch(base + "/functions/v1/admin-login", { method: "POST" }))
      .status,
    403,
  );
  const config = await (await fetch(base + "/supabase-config.js")).text();
  assert(!config.includes(key) && !config.includes("supabase.co"));
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== base) {
      errors.push("Unexpected external request");
      return r.abort();
    }
    if(url.pathname==="/functions/v1/ot-public-status")return r.fulfill({json:{completed:false,inProgress:false}});
    if (url.pathname.startsWith("/rest/")) return r.fulfill({ json: [] });
    return r.continue();
  });
  await page.goto(base);
  assert.equal(
    await page.title(),
    "Local 100 Work Equipment Overtime Call System (OTCS)",
  );
  assert.equal(await page.locator("h1").textContent(), await page.title());
  assert((await page.innerText("body")).includes("OTCS-STAGING"));
  const logo = page.locator("header img");
  assert.equal(await logo.getAttribute("src"), "./Local-100-logo.png");
  for (const width of [320, 375, 390, 430, 600, 601, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    const size = width <= 600 ? 55 : 76;
    assert.deepEqual(
      await logo.evaluate((img) => [
        img.naturalWidth, img.naturalHeight, img.width, img.height,
        document.documentElement.scrollWidth,
      ]),
      [1254, 1254, size, size, width],
    );
  }
  await page.click("nav button:last-child");
  await page.waitForSelector("#adminPin");
  assert.deepEqual(errors, []);
  console.log("Staging preview restrictions and branding passed");
} finally {
  await browser?.close();
  child.kill();
}
