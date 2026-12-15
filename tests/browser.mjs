import { execFileSync } from "node:child_process";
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
  // The completed session fixture is dated January 4 in New York.
  await p.clock.install({ time: new Date("2026-01-04T17:00:00Z") });
  const worker = (await import("data:text/javascript;base64,"+execFileSync(process.execPath,["tests/hosted/acceptance.mjs"],{maxBuffer:5000000}).toString("base64"))).default;
  const capture=async name=>{
    for(const width of [1280,390]){
      await p.setViewportSize({width,height:width===390?844:900});
      await p.evaluate(()=>window.scrollTo(0,0));
      if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)) throw Error("Overflow: "+name);
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+"/"+width+"-"+name+".png",fullPage:true});
    }
  };
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("console", msg=>{if(msg.type()==="error" && !msg.text().includes("503")) errors.push(msg.text())});
  p.on("pageerror", (e) => errors.push(e.message));
  const roster = ["CI", "Painter", "CTA"].map((department, i) => ({
    id: i + 1,
    employee_name: department + " person",
    department,
    seniority_number: i + 1,
    prep_booth_qualified: i===0,
    ci_ot_hours: i===0?8:0,
    painter_ot_hours: 0,
  }));
  let list = null,
    board = null;
  let starts = 0, publications = 0;
  let active = null,
    completed = false,
    failStatus = false;
  const history = [3, 2, 1, 0].map((i) => ({
    session_date: i ? "2026-01-0" + i : "2025-12-22",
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
      const res=await worker.fetch(new Request(req.url()));
      return route.fulfill({ body: Buffer.from(await res.arrayBuffer()),contentType:res.headers.get("content-type") });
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
    if (file === "employees" && url.searchParams.has("ot_history.limit"))
      return send([{id:1,ot_history:[{employee_id:1,snapshot_date:"2026-01-04",ci_ot_hours:16},{employee_id:1,snapshot_date:"2026-01-02",ci_ot_hours:8},{employee_id:1,snapshot_date:"2025-12-22",ci_ot_hours:0}]}]);
    if (file === "employees") return send(roster);
    if (file === "ot_sessions") {
      return send(history.slice(0, Number(url.searchParams.get("limit"))));
    }
    if (file === "ot-adjustment-history") return send({success:true,records:[],page_size:10});
    if (file === "ot-public-status") return send({today:"2026-01-04",completed,inProgress:!!active});
    if (file === "admin-login") {
      if(req.postDataJSON().pin==="9999")return send({success:false,error:"Invalid PIN"});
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
        if (b.operation === "save") {
          publications++;
          await new Promise(resolve=>setTimeout(resolve,450));
          if (publications===1) return send({success:false,error:"Test service unavailable"});
          list.updated_at = "2026-01-04T17:17:00Z";
          list.revision = "published";
        }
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
        if (b.operation !== "read") {list.committed = b.operation !== "start";list.pending=["save","edit"].includes(b.operation);}
        return send({ success: true, list });
      case "ot-assignment":
        board = b.operation === "clear" ? null : {
          message: b.message,
          updated_at: new Date().toISOString(),
          expires_at: new Date((await p.evaluate(() => Date.now())) + 1200).toISOString(),
        };
        return send({ success: true, board });

      case "ot-call-status":
        if (failStatus) {
          return route.fulfill({ status: 503, json: { error: "Offline" } });
        }
        return send({ success: true, active, completed });
      case "ot-call-start":
        starts++;
        active = { id: 7, scope: b.scope, date: "2026-01-04", actions: [] };
        return send({ success: true, session_id: 7 });
      case "ot-call-action":
        active.actions = active.actions.filter(
          (a) => a.employee_id !== b.employee_id,
        );
        if (b.operation === "submit") active.actions.push(b);
        break;
      case "ot-call-complete":
        roster[0].ci_ot_hours=16;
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
        !document.querySelector("#callButton").disabled ||
        !document.querySelector("#cancelButton").disabled,
    );
  };
  await p.goto("https://test.invalid/index.html");
  assert(await p.isDisabled("#cancelButton"));
  const readyText="OT Call: Not Started · Ready to start a call.";
  await p.waitForSelector("#callButton:enabled");
  assert.equal(await p.textContent("#callStatus"),readyText);
  assert(await p.isDisabled("#completeButton"));
  await capture("signed-out");
  for (const dismiss of [()=>p.click("#adminLoginCancel"),()=>p.keyboard.press("Escape")]) {
    await p.click("#callButton");
    await p.waitForSelector("#signIn[open]");
    await dismiss();
    await p.waitForSelector("#signIn",{state:"hidden"});
    assert.equal(starts,0);
    assert(await p.isEnabled("#callButton"));
  }
  await p.click("#callButton");
  await p.waitForSelector("#signIn[open]");
  await capture("call-login");
  await p.fill("#adminPin","9999");
  await p.click("#adminLoginButton");
  await p.waitForSelector("#adminLoginMessage:not(:empty)");
  assert.equal(await p.textContent("#adminLoginMessage"),"Invalid PIN");
  await capture("invalid-pin");
  assert.equal(starts,0);
  await p.fill("#adminPin","1234");
  assert.equal(await p.textContent("#adminLoginMessage"),"");
  await p.click("#adminLoginButton");
  await p.waitForSelector("#cancelButton:enabled");
  assert.equal(starts,1);
  assert(await p.isDisabled("#callButton"));
  await p.click("#cancelButton");
  await p.click("#decision button:last-child");
  await p.waitForSelector("#callButton:enabled");
  assert.equal(await p.textContent("#callStatus"),readyText);
  await capture("ready");
  console.log("PASS eligible public Call, exact status, Cancel and Escape dismissal, invalid PIN, single automatic start and restored availability");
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

  await p.waitForSelector("#callButton:enabled");
  assert.equal(await color("#callButton"), "rgb(8, 115, 68)");
  await p.click("#callButton");
  await p.waitForSelector("#ctaTable select");
  assert.equal(starts,2);
  assert(await p.isHidden("#signIn"));
  console.log("PASS authenticated immediate start");
  assert.equal(await p.locator("#ctaTable td").count(), 3);
  assert.equal(await p.locator("#painterTable select").count(), 1);
  assert(await p.isEnabled("#completeButton"));
  await capture("active");
  await p.click("#completeButton");
  assert((await p.innerText("#callStatus")).includes("Select at least"));
  assert(!completed);
  assert.equal(await color("#cancelButton"), "rgb(179, 35, 49)");
  await p.click("#cancelButton");
  await capture("cancel-confirm");
  await p.click("#decision button:first-child");
  assert(active);
  await p.click("#cancelButton");
  await p.click("#decision button:last-child");
  await p.click("#callButton");
  await p.selectOption("#ciTable select", "P");
  await p.waitForSelector("#ciTable input:enabled");
  assert(!(await p.isChecked("#ciTable input")));
  for(const width of [1280,390]){
    await p.setViewportSize({width,height:900});
    await p.waitForTimeout(150); await p.click("#ciTable select");
    await p.waitForSelector("#otChoices [aria-selected=true]");
    await p.hover("#otChoices [data-index='2']");
    assert.equal(await color("#otChoices [aria-selected=true]"),"rgb(7, 85, 56)");
    assert.equal(await color("#otChoices [data-index='2']"),"rgb(206, 242, 220)");
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+"/"+width+"-dropdown.png",fullPage:false});
    await p.keyboard.press("Escape");
  }
  await p.check("#ciTable input");
  await p.waitForSelector("#ciTable input:checked:enabled");
  await p.selectOption("#painterTable select","S");
  await p.waitForSelector("#painterTable input:enabled");
  await p.check("#painterTable input");
  await p.waitForSelector("#painterTable input:checked:enabled");
  await p.click("#ctaTable select"); await p.locator("#otChoices [role=option]").filter({hasText:"N/C"}).click({timeout:3000});
  await p.waitForSelector("#ctaTable input:enabled");
  await p.check("#ctaTable input");
  await p.waitForSelector("#ctaTable input:checked:enabled");
  await p.reload();
  await p.waitForFunction(()=>document.querySelector("#callStatus").textContent.includes("In Progress"));
  for (const id of ["callButton","cancelButton","completeButton"]) assert(await p.isDisabled("#"+id));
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
  assert.equal(await color("#completeButton"), "rgb(17, 93, 173)");
  await p.click("#completeButton");
  await p.keyboard.press("Escape");
  assert(!completed);
  await p.click("#completeButton");
  await p.click("#decision button:last-child");
  await p.waitForSelector("#ciTable .tc-dot.enabled");
  assert.equal(await p.locator("#callList tbody .tc-dot.enabled").count(),3);
  assert(await p.isDisabled("#cancelButton"));
  assert(await p.isDisabled("#callButton"));
  assert(await p.isDisabled("#completeButton"));
  console.log("PASS active public controls disabled, admin recovery, all controls locked after completion");
  assert.equal(await color("#ciTable .tc-dot.enabled"), "rgb(25, 135, 84)");
  assert.deepEqual(await p.evaluate(()=>sortEmployees([{hours:16,seniority:1},{hours:8,seniority:3},{hours:8,seniority:2}]).map(e=>e.seniority)),[2,3,1]);
  assert.equal(await p.locator("#ciTable tr td").nth(2).textContent(),"16");
  await capture("call");
  await p.click("nav button:nth-child(2)");
  await p.waitForSelector("#otHistory tbody .action-p");
  assert.equal(await p.locator("#otHistory table").count(),3);
  assert.deepEqual(await p.locator("#otHistory table").first().locator("th[colspan='2']").allTextContents(),["01/04/26","01/03/26","01/02/26","01/01/26","12/22/25"]);
  assert.equal(await p.locator("#otHistory tbody tr").first().locator("td").nth(7).textContent(),"8");
  assert.equal(await p.locator("#otHistory tbody tr").first().locator("td").nth(11).textContent(),"0");
  for (const [i,table] of (await p.locator("#otHistory table").all()).entries()) {
    assert.deepEqual(await table.locator("thead tr:last-child th").allTextContents(),
      Array(5).fill(i===2?["Action"]:["Hours","Action"]).flat());
    assert.equal(await table.locator("thead [class^=action-]").count(),0);
  }
  assert.equal(await p.locator("#otHistory tbody tr").first().locator("td").nth(5).textContent(),"—");
  assert.equal(await p.locator("#otHistory table").last().locator("tbody td").nth(1).textContent(),"");
  console.log("PASS five nonconsecutive dates, exact snapshots, missing data, CTA and header structure");
  await capture("history");
  const older=history.splice(3);
  await p.click("nav button:nth-child(2)");
  await p.waitForFunction(()=>document.querySelectorAll("#otHistory th[colspan=\x272\x27]").length===6);
  await capture("history-three");
  history.push(...older);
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
    /Independence Day · 07\/03\/26/,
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
    ["—", "P", "S"],
  );
  await p.selectOption("#holidayList select", "P");
  await p.click("#holidaySave");
  await p.waitForSelector("#holidaySave:disabled");
  assert.equal(await p.textContent("#holidaySave"),"Publishing…");
  await p.waitForSelector("#holidayNotice.failure");
  assert(await p.isEnabled("#holidaySave"));
  assert.equal(await p.inputValue("#holidayList select"),"P");
  assert.equal(await p.locator("#holidayState .pending").count(),0);
  await capture("holiday-error");
  await p.click("#holidaySave");
  await p.waitForSelector("#holidayNotice.success");
  assert.equal(publications,2);
  assert.equal(await p.textContent("#holidayNotice"),"Pending Holiday OT list published successfully.");
  assert(await p.isDisabled("#holidaySave"));
  assert(await p.isEnabled("#holidayCommit"));
  assert.match(await p.textContent("#holidayState"),/12:17 PM New York time/);
  await capture("pending");
  await p.reload();
  await p.click("nav button:nth-child(3)");
  await p.waitForSelector("#holidayState .pending");
  assert.equal(await p.textContent("#holidayList td.choice-P"),"P");
  assert(await p.isHidden("#holidayActions"));
  await capture("public-pending");
  await p.click("#holidayManage");
  await p.fill("#adminPin","1234");
  await p.click("#adminLoginButton");
  await p.waitForSelector("#holidayList select");
  assert(await p.isDisabled("#holidaySave"));
  await p.selectOption("#holidayList select","S");
  assert(await p.isEnabled("#holidaySave"));
  console.log("PASS pending publication failure, retry, timestamp, public refresh, edit and duplicate guard");
  await p.click("#holidayCommit");
  await p.click("#decision button:first-child");
  assert(list.pending);
  await p.click("#holidayCommit");
  await p.click("#decision button:last-child");
  await p.waitForSelector("#holidayEdit");
  await p.click("#holidayStart button");
  await p.click("#decision button:first-child");
  assert(list.committed);
  await p.click("#holidayEdit");
  await p.click("#decision button:first-child");
  assert(!list.pending);
  await p.click("#holidayEdit");
  await p.click("#decision button:last-child");
  await p.waitForSelector("#holidaySave");
  await p.selectOption("#holidayList select", "S");
  await p.click("#holidayCommit");
  await p.click("#decision button:last-child");
  await p.waitForSelector("#holidayEdit");
  await capture("holiday");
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
  await capture("assignment");
  await p.click("#assignmentClear");
  await p.click("#decision button:first-child");
  assert.equal(board.message,"Next shift");
  await p.click("#assignmentClear");
  await p.click("#decision button:last-child");
  await p.waitForFunction(
    () =>
      document.querySelector("#assignmentMessage").textContent ===
        "No current assignment.",
  );
  await p.click("nav button:last-child");
  await capture("dashboard");
  await p.click("#manageEmployeesButton");
  await p.waitForSelector("#manageCITable button");
  await capture("employees");
  const cancelDialog=async name=>{
    await p.waitForSelector("#decision[open]");
    await capture(name);
    await p.click("#decision button:first-child");
  };
  await p.click("#manageCITable .manage-remove-button");
  await cancelDialog("remove");
  await p.click("#manageCITable .manage-edit-button");
  await p.waitForSelector("#editEmployeeName");
  await capture("edit");
  await p.click("#cancelEditEmployeeButton");
  await p.click("#addEmployeeButton");
  await p.waitForSelector("#addEmployeeName");
  assert(await p.isDisabled("#submitAddEmployeeButton"));
  await capture("add");
  await p.fill("#addEmployeeName","Synthetic");
  await p.fill("#addEmployeeSeniority","9");
  await p.selectOption("#addEmployeeDepartment","CTA");
  assert(await p.isHidden("#addEmployeePrepField"));
  assert(await p.isEnabled("#submitAddEmployeeButton"));
  await p.click("#cancelAddEmployeeButton");
  await p.click("#backToAdminButton");
  await p.click("#adjustOTHoursButton");
  await p.selectOption("#adjustOtEmployee","1");
  await p.fill("#adjustOtAmount","-17");
  assert(await p.isDisabled("#submitAdjustOtHoursButton"));
  await p.fill("#adjustOtAmount","8");
  assert.equal(await p.inputValue("#adjustOtNewHours"),"24");
  await capture("adjust");
  await p.click("#submitAdjustOtHoursButton");
  await cancelDialog("adjust-confirm");
  await p.click("#cancelAdjustOtHoursButton");
  await p.click("#newJobPickButton");
  await p.selectOption("#newJobPickDepartment","Painter");
  await p.fill("#newJobPickPin","123456");
  await capture("job-pick");
  await p.click("#submitNewJobPickButton");
  await cancelDialog("reset");
  await p.click("#cancelNewJobPickButton");
  await p.click("#changeAdminPinButton");
  await p.fill("#changeAdminCurrentPin","123456");
  await p.fill("#changeAdminNewPin","123");
  await p.fill("#changeAdminConfirmPin","123");
  assert(await p.isDisabled("#submitChangeAdminPinButton"));
  await p.fill("#changeAdminNewPin","45678");
  await p.fill("#changeAdminConfirmPin","45678");
  await capture("pin");
  await p.click("#submitChangeAdminPinButton");
  await cancelDialog("pin-confirm");
  await p.click("#cancelChangeAdminPinButton");
  await p.click("#adminLogoutButton");
  await p.waitForSelector("#adminPin");
  await capture("login");
  assert.equal(await p.evaluate(() => getAdminToken()), null);
  await p.click("nav button:nth-child(3)");
  await p.waitForSelector("#holidayList td");
  await capture("holiday-public");
  await p.click("#holidayManage");
  await p.click("#adminLoginCancel");
  assert(await p.isHidden("#holidayStart"));
  assert(await p.isHidden("#holidayEdit"));
  await p.click("nav button:nth-child(4)");
  assert(await p.isHidden("#assignmentForm"));
  await p.click("#assignmentManage");
  await p.fill("#adminPin","123456");
  await p.click("#adminLoginButton");
  await p.waitForSelector("#assignmentForm");
  // A different steward may start or complete a call while the PIN prompt is open.
  const priorStarts = starts;
  for (const phase of ["active", "completed"]) {
    active = null;
    completed = false;
    await p.reload();
    await p.click("#callButton");
    await p.waitForSelector("#signIn[open]");
    if (phase === "active") active = {id:8,scope:"Combined",date:"2026-01-04",actions:[]};
    else completed = true;
    await p.fill("#adminPin","1234");
    await p.click("#adminLoginButton");
    if (phase === "active") await p.waitForSelector("#cancelButton:enabled");
    else await p.waitForFunction(()=>document.querySelector("#callStatus").textContent==="OT Call: Completed");
    assert.equal(starts,priorStarts);
    assert(await p.isDisabled("#callButton"));
  }
  console.log("PASS no duplicate start when another steward starts or completes during authentication");
  assert.deepEqual(errors, []);
  console.log("Isolated browser checks passed");
} finally {
  await browser.close();
}
