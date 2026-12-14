import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const holidays = JSON.parse(await readFile("tests/holidays.json", "utf8"));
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
  let list = null,
    board = null;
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
    if (file === "supabase-config.js") {
      return route.fulfill({
        contentType: "text/javascript",
        body:
          'const SUPABASE_REST_URL="/rest",SUPABASE_FUNCTIONS_URL="/functions",SUPABASE_PUBLISHABLE_KEY="fake"',
      });
    }
    if (/^[\w.-]+\.(js|html|css|png|jpg)$/.test(file)) {
      return route.fulfill({ path: file });
    }
    const send = (json) => route.fulfill({ json });
    if (file === "holiday_catalog") {
      return send(
        holidays.map((name, i) => ({
          slot: i + 1,
          name,
        })),
      );
    }
    if (file === "holiday_ot") return send(list?.committed ? [list] : []);
    if (file === "ot_assignment") return send(board ? [board] : []);
    if (file === "employees") return send(roster);
    if (file === "ot_sessions") {
      return send(history.slice(0, Number(url.searchParams.get("limit"))));
    }
    if (file === "admin-login") {
      return send({ success: true, token: "a".repeat(64), expires_in: 28800 });
    }
    if (file === "admin-logout") return send({ success: true });
    if (file === "admin-validate") return send({ valid: true });
    if (
      file === "admin-change-pin" &&
      req.postDataJSON().token === "a".repeat(64)
    ) {
      return send({ success: true });
    }
    if (req.headers().authorization !== "Bearer " + "a".repeat(64)) {
      return route.abort();
    }
    const b = req.postDataJSON() || {};
    if (
      [
        "employee-add",
        "employee-edit",
        "employee-remove",
        "ot-hours-adjust",
        "ot-adjustment-history",
        "ot-new-job-pick",
      ].includes(file)
    ) {
      return send({ success: true });
    }
    switch (file) {
      case "ot-holiday":
        if (b.operation === "start") {
          list = {
            slot: b.slot,
            work_date: b.date,
            updated_at: new Date().toISOString(),
            revision: "test",
            committed: false,
            choices: {},
          };
        }
        if (b.operation === "save" || b.operation === "commit") {
          list.choices = b.choices;
        }
        if (b.operation !== "read") list.committed = b.operation === "commit";
        return send({ success: true, list });
      case "ot-assignment":
        board = b.operation === "clear" ? null : {
          message: b.message,
          updated_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 1200).toISOString(),
        };
        return send({ success: true, board });

      case "ot-call-status":
        if (failStatus) {
          return route.fulfill({ status: 503, json: { error: "Offline" } });
        }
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
  const title = "Local 100 Work Equipment Overtime Call System (OTCS)";
  assert.equal(await p.title(), title);
  assert.equal(await p.textContent("header h1"), title);
  assert(await p.locator("header img").evaluate((img) => img.naturalWidth > 0));
  const color = (selector) =>
    p.locator(selector).first().evaluate((el) =>
      getComputedStyle(el).backgroundColor
    );
  assert.deepEqual(
    await p.locator("#ciTable,#painterTable,#ctaTable").evaluateAll((rows) =>
      rows.map((r) => r.id)
    ),
    ["ciTable", "painterTable", "ctaTable"],
  );
  // Browser client contracts only. All requests are intercepted above.
  await p.evaluate(async () => {
    await addEmployee("Synthetic", 4, "CI", false);
    await editEmployee(4, "Synthetic edited", 4, true);
    await adjustOtHours(4, 8);
    await getAdjustmentHistory();
    await removeEmployee(4);
    await newJobPick("Painter", "1234");
    await changeAdminPin("1234", "2345", "2345");
  });
  assert.equal(await p.evaluate(() => getAdminToken()), null);
  await p.reload();
  await login();
  await p.selectOption("#callScope", "CI");
  await p.waitForSelector("#callButton:enabled");
  assert.equal(await color("#callButton"), "rgb(0, 114, 188)");
  await p.click("#callButton");
  await p.waitForSelector("#ctaTable select");
  assert.equal(await p.locator("#ctaTable td").count(), 3);
  assert.equal(await p.locator("#painterTable select").count(), 0);
  assert(await p.isDisabled("#completeButton"));
  assert.equal(await color("#cancelButton"), "rgb(184, 50, 50)");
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
  assert.equal(await color("#completeButton"), "rgb(25, 135, 84)");
  await p.click("#completeButton");
  await p.waitForSelector("#ciTable .tc-dot.enabled");
  assert(await p.isDisabled("#cancelButton"));
  assert(await p.isDisabled("#callButton"));
  assert.equal(await color("#ciTable .tc-dot.enabled"), "rgb(25, 135, 84)");
  await p.click("nav button:nth-child(2)");
  await p.waitForSelector("#otHistory thead .action-p");
  assert.deepEqual(
    await p.evaluate(() =>
      ["p", "s", "c"].map((a) =>
        getComputedStyle(
          document.querySelector("#otHistory thead .action-" + a),
        ).backgroundColor
      )
    ),
    ["rgb(21, 115, 67)", "rgb(0, 101, 170)", "rgb(182, 37, 37)"],
  );
  assert.deepEqual(
    await p.locator("#otHistory thead tr:last-child th").allTextContents(),
    ["P", "S", "C", "P", "S", "C", "P", "S", "C"],
  );
  assert.equal(await p.locator("#otHistory tbody .action-p").count(), 1);
  assert.deepEqual(
    await p.locator("#otHistory th[colspan='3']").allTextContents(),
    ["2026-01-04", "2026-01-03", "2026-01-02"],
  );
  await p.click("nav button:nth-child(3)");
  await p.waitForSelector("#holidaySlot");
  assert.deepEqual(
    await p.locator("#holidaySlot option").allTextContents(),
    holidays,
  );
  await p.selectOption("#holidaySlot", "6");
  await p.fill("#holidayDate", "2026-07-03");
  await p.click("#holidayStart button");
  await p.waitForSelector("#holidayList select");
  assert.match(
    await p.textContent("#holidayState"),
    /Independence Day · 2026-07-03/,
  );
  assert.equal(await p.inputValue("#holidaySlot"), "6");
  assert.equal(await p.locator("#holidaySlot option").count(), 11);
  assert.equal(await p.locator("#holidayList select").count(), 3);
  assert.deepEqual(
    await p
      .locator("#holidayList select")
      .first()
      .locator("option")
      .allTextContents(),
    ["", "P", "S"],
  );
  await p.selectOption("#holidayList select", "P");
  await p.click("#holidaySave");
  await p.click("#holidayCommit");
  await p.waitForSelector("#holidayEdit");
  await p.click("#holidayEdit");
  await p.waitForSelector("#holidaySave");
  await p.selectOption("#holidayList select", "S");
  await p.click("#holidayCommit");
  await p.waitForSelector("#holidayEdit");
  await p.click("nav button:nth-child(4)");
  const message = "<b>Track 1 & 2</b>";
  await p.fill("#assignmentText", message);
  await p.click("#assignmentForm button");
  await p.waitForFunction(
    (m) => document.querySelector("#assignmentMessage").textContent === m,
    message,
  );
  assert.equal(await p.locator("#assignmentMessage b").count(), 0);
  await p.waitForFunction(
    () =>
      document.querySelector("#assignmentMessage").textContent ===
        "No current assignment.",
  );
  await p.fill("#assignmentText", "Next shift");
  await p.click("#assignmentForm button");
  await p.waitForFunction(
    () =>
      document.querySelector("#assignmentMessage").textContent === "Next shift",
  );
  await p.click("#assignmentClear");
  await p.waitForFunction(
    () =>
      document.querySelector("#assignmentMessage").textContent ===
        "No current assignment.",
  );
  await p.click("nav button:last-child");
  await p.click("#adminLogoutButton");
  await p.waitForSelector("#adminPin");
  assert.equal(await p.evaluate(() => getAdminToken()), null);
  await p.click("nav button:nth-child(3)");
  await p.waitForSelector("#holidayList td");
  assert(await p.isHidden("#holidayStart"));
  assert(await p.isHidden("#holidayEdit"));
  await p.click("nav button:nth-child(4)");
  assert(await p.isHidden("#assignmentForm"));
  assert.deepEqual(errors, []);
  console.log("Isolated browser checks passed");
} finally {
  await browser.close();
}
