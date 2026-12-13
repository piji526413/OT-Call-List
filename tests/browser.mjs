import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({ serviceWorkers: "block" });
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const roster = ["CI", "Painter", "CTA"].map((department, i) => ({
    id: i + 1,
    employee_name: department + " person",
    department,
    seniority_number: i + 1,
    ci_ot_hours: 0,
    painter_ot_hours: 0,
  }));
  let active = null,
    completed = false,
    failStatus = false;
  const history = [3, 2, 1].map((i) => ({
    session_date: "2026-01-0" + i,
    ot_calls: [],
  }));
  await p.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      file = url.pathname.split("/").pop();
    if (url.host !== "test.invalid") return route.abort();
    if (file === "supabase-config.js")
      return route.fulfill({
        contentType: "text/javascript",
        body: 'const SUPABASE_REST_URL="/rest",SUPABASE_FUNCTIONS_URL="/functions",SUPABASE_PUBLISHABLE_KEY="fake"',
      });
    if (/^[\w.-]+\.(js|html|css|png|jpg)$/.test(file))
      return route.fulfill({ path: file });
    const send = (json) => route.fulfill({ json });
    if (file === "employees") return send(roster);
    if (file === "ot_sessions")
      return send(history.slice(0, Number(url.searchParams.get("limit"))));
    if (file === "admin-login")
      return send({ success: true, token: "a".repeat(64), expires_in: 28800 });
    if (file === "admin-logout") return send({ success: true });
    if (file === "admin-validate") return send({ valid: true });
    if (req.headers().authorization !== "Bearer " + "a".repeat(64))
      return route.abort();
    const b = req.postDataJSON() || {};
    switch (file) {
      case "ot-call-status":
        if (failStatus)
          return route.fulfill({ status: 503, json: { error: "Offline" } });
        return send({ success: true, active, completed });
      case "ot-call-start":
        active = { id: 7, scope: b.scope, date: "2026-01-04", actions: [] };
        return send({ success: true, session_id: 7 });
      case "ot-call-action":
        active.actions = active.actions.filter(
          (a) => a.employee_id !== b.employee_id,
        );
        if (b.operation === "submit") active.actions.push(b);
        break;
      case "ot-call-complete":
        history.unshift({
          session_date: active.date,
          ot_calls: active.actions,
        });
        active = null;
        completed = true;
        break;
      case "ot-call-cancel":
        active = null;
        break;
      default:
        return route.abort();
    }
    return send({ success: true });
  });
  p.on("dialog", (d) => d.accept());
  const login = async () => {
    await p.click("nav button:last-child");
    await p.fill("#adminPin", "1234");
    await p.click("#adminLoginButton");
    await p.waitForSelector("#adminLogoutButton");
    await p.click("nav button:first-child");
    await p.waitForFunction(
      () =>
        !document.querySelector("#callScope").disabled ||
        !document.querySelector("#cancelButton").disabled,
    );
  };
  await p.goto("https://test.invalid/index.html");
  assert(await p.isDisabled("#cancelButton"));
  await login();
  await p.selectOption("#callScope", "CI");
  await p.click("#callButton");
  await p.waitForSelector("#ctaTable select");
  assert.equal(await p.locator("#ctaTable td").count(), 3);
  assert.equal(await p.locator("#painterTable select").count(), 0);
  assert(await p.isDisabled("#completeButton"));
  await p.click("#cancelButton");
  await p.click("#callButton");
  await p.selectOption("#ciTable select", "P");
  await p.waitForSelector("#ciTable input:enabled");
  assert(!(await p.isChecked("#ciTable input")));
  await p.check("#ciTable input");
  await p.waitForSelector("#ciTable input:checked:enabled");
  await p.selectOption("#ctaTable select", "N/C");
  await p.waitForSelector("#ctaTable input:enabled");
  await p.reload();
  assert(await p.isDisabled("#cancelButton"));
  await login();
  assert(await p.isChecked("#ciTable input"));
  assert.equal(await p.inputValue("#ctaTable select"), "N/C");
  failStatus = true;
  await p.evaluate(() => window.dispatchEvent(new Event("ot-refresh")));
  await p.waitForSelector("#otRetry");
  assert(await p.isDisabled("#completeButton"));
  assert.equal(await p.locator("#ctaTable select").count(), 0);
  failStatus = false;
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await p.waitForSelector("#completeButton:enabled");
  await p.click("#completeButton");
  await p.waitForSelector("#ciTable .tc-dot.enabled");
  assert(await p.isDisabled("#cancelButton"));
  assert(await p.isDisabled("#callButton"));
  await p.click("nav button:nth-child(2)");
  assert.deepEqual(
    await p.locator("#otHistory thead tr:last-child th").allTextContents(),
    ["P", "S", "C", "P", "S", "C", "P", "S", "C"],
  );
  assert.equal(await p.locator("#otHistory tbody .action-p").count(), 1);
  assert.deepEqual(
    await p.locator("#otHistory th[colspan='3']").allTextContents(),
    ["2026-01-04", "2026-01-03", "2026-01-02"],
  );
  assert.deepEqual(
    await p
      .locator("#otHistory thead tr:last-child th")
      .evaluateAll((cells) =>
        cells.slice(0, 3).map((el) => getComputedStyle(el).backgroundColor),
      ),
    ["rgb(21, 115, 67)", "rgb(0, 101, 170)", "rgb(182, 37, 37)"],
  );
  await p.click("nav button:last-child");
  await p.click("#adminLogoutButton");
  await p.waitForSelector("#adminPin");
  assert.equal(await p.evaluate(() => getAdminToken()), null);
  assert.deepEqual(errors, []);
  console.log("Isolated browser checks passed");
} finally {
  await browser.close();
}
