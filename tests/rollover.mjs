// Exercise the real preview scripts against an isolated, date-aware API fixture.
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const worker = (
  await import(
    "data:text/javascript;base64," +
      execFileSync(process.execPath, ["tests/hosted/acceptance.mjs"], {
        maxBuffer: 5000000,
      }).toString("base64")
  )
).default;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const before = "2026-12-13",
  after = "2026-12-14";
async function run(mode) {
  // UTC is already December 14 at 23:59:59 in New York.
  const p = await browser.newPage({
    timezoneId: "UTC",
    viewport: { width: mode === "finish" ? 390 : 1280, height: 900 },
  });
  p.setDefaultTimeout(6000);
  await p.clock.setFixedTime(new Date("2026-12-14T04:59:59Z"));
  let today = before;
  const roster = ["CI", "CI", "Painter", "Painter", "CTA"].map(
    (department, i) => ({
      id: i + 1,
      department,
      employee_name: "Synthetic " + (i + 1),
      seniority_number: (i % 2) + 1,
      ci_ot_hours: i < 2 ? 8 : 0,
      painter_ot_hours: i === 2 ? 8 : 0,
      active: true,
    }),
  );
  const actions = ["P", "S", "C", "N/C"].map((response, i) => ({
    employee_id: i + 1,
    response,
    tour_change: i % 2 === 0,
  }));
  const unfinished = ["cancel", "finish"].includes(mode);
  let active = unfinished
    ? { id: 19, scope: "Combined", date: before, actions }
    : null;
  const history = unfinished
    ? []
    : [{ session_date: before, ot_calls: actions }];
  const calls = { roster: 0, status: 0, history: 0 };
  const writes = [],
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      name = url.pathname.split("/").pop();
    const send = (json) => route.fulfill({ json });
    if (url.hostname === "test.invalid") {
      const res = await worker.fetch(new Request(req.url()), {
        OTCS_STAGING_PUBLISHABLE_KEY: "sb_publishable_testing",
      });
      return route.fulfill({
        body: Buffer.from(await res.arrayBuffer()),
        contentType: res.headers.get("content-type"),
      });
    }
    if (url.hostname !== "mssoduthknkzaxizzptm.supabase.co")
      return route.abort();
    if (name === "employees") {
      if (url.searchParams.has("ot_history.limit")) return send([]);
      calls.roster++;
      return send(roster);
    }
    if (name === "ot_sessions") {
      calls.history++;
      return send(history);
    }
    if (name === "ot-public-status")
      return send({today, inProgress:!!active,completed:history.some(h=>h.session_date===today)});
    if (name === "admin-login")
      return send({ success: true, token: "a".repeat(64), expires_in: 28800 });
    if (name === "admin-validate") return send({ valid: true });
    if (name === "admin-logout") return send({ success: true });
    if (name === "ot-call-status") {
      calls.status++;
      return send({
        success: true,
        today,
        active,
        completed: history.some((h) => h.session_date === today),
      });
    }
    if (name === "ot-call-complete" || name === "ot-call-cancel") {
      writes.push([name, req.postDataJSON().session_id]);
      if (name === "ot-call-complete")
        history.unshift({
          session_date: active.date,
          ot_calls: active.actions,
        });
      active = null;
      return send({ success: true });
    }
    errors.push(name);
    return route.abort();
  });
  const login = async () => {
    await p.click("nav button:last-child");
    await p.fill("#adminPin", "1234");
    await p.click("#adminLoginButton");
    await p.waitForSelector("#adminLogoutButton");
    await p.click("nav button:first-child");
  };
  const settle = async () => {
    // Wait for any status, roster and history requests chained by the UI.
    await p.waitForTimeout(100);
    await p.waitForLoadState("networkidle");
  };
  const blank = async () => {
    assert.equal(
      await p
        .locator(
          "#callList tbody .action-badge,#callList tbody .tc-dot.enabled",
        )
        .count(),
      0,
    );
  };
  await p.goto("https://test.invalid/index.html");
  if (mode !== "public") await login();
  await settle();
  if (!unfinished) {
    assert.deepEqual(
      await p.locator("#callList tbody .action-badge").allTextContents(),
      ["P", "S", "N/C", "C"],
    );
    assert.equal(await p.locator("#callList tbody .tc-dot.enabled").count(), 2);
  }
  assert(await p.isDisabled("#callButton"));
  const old = { ...calls };
  // An independent balance update must be picked up without reloading the tab.
  if (mode === "public") roster[0].ci_ot_hours = 16;
  const refreshed = p.waitForResponse(r => r.url().includes("/ot_sessions?"));
  today = after;
  await p.clock.setFixedTime(new Date("2026-12-14T05:00:00Z"));
  await p.waitForFunction(() =>
    document.querySelector("#currentDate").textContent.includes("December 14"),
  );
  await refreshed;
  await settle();
  assert(calls.roster > old.roster && calls.history > old.history);
  if (mode !== "public") assert(calls.status > old.status);
  const order = (id) =>
    p
      .locator("#" + id + " tr")
      .evaluateAll((rows) => rows.map((r) => Number(r.dataset.otEmployee)));
  assert.deepEqual(await order("ciTable"), mode === "public" ? [2, 1] : [1, 2]);
  assert.deepEqual(await order("painterTable"), [4, 3]);
  assert.deepEqual(await order("ctaTable"), [5]);
  if (unfinished) {
    const pending = async () => {
      await p.waitForSelector("#completeButton:enabled");
      assert.deepEqual(
        await p
          .locator("#callList tbody select")
          .evaluateAll((s) => s.map((e) => e.value)),
        ["P", "S", "N/C", "C", ""],
      );
      assert.equal(await p.locator("#callList tbody input:checked").count(), 2);
      assert(await p.isDisabled("#callButton"));
    };
    await pending();
    await p.reload();
    await login();
    await pending();
    await p.click(mode === "finish" ? "#completeButton" : "#cancelButton");
    assert((await p.innerText("#decision")).includes(before));
    await p.click("#decision button:last-child");
    await p.waitForSelector("#callButton:enabled");
    assert.deepEqual(writes, [
      [mode === "finish" ? "ot-call-complete" : "ot-call-cancel", 19],
    ]);
    assert.deepEqual(
      history.map((h) => h.session_date),
      mode === "finish" ? [before] : [],
    );
  } else {
    assert(await p.isEnabled("#callButton"));
    assert.deepEqual(writes, []);
    if (mode !== "public") {
      await p.click("nav button:last-child");
      await p.click("#adminLogoutButton");
      await p.waitForSelector("#adminPin");
      await settle();
      assert(await p.isEnabled("#callButton"));
      await login();
      await p.waitForSelector("#callButton:enabled");
    }
  }
  await blank();
  await p.reload();
  await settle();
  await blank();
  assert(await p.isEnabled("#callButton"));
  assert.equal(await p.textContent("#callStatus"),"OT Call: Not Started · Ready to start a call.");
  if (history.length)
    assert((await p.textContent("#otHistory")).includes("12/13/26"));
  await login();
  await p.waitForSelector("#callButton:enabled");
  await blank();
  assert.deepEqual(errors, []);
  await p.close();
  console.log("PASS", mode);
}
try {
  for (const mode of ["completed", "public", "finish", "cancel"])
    await run(mode);
} finally {
  await browser.close();
}
