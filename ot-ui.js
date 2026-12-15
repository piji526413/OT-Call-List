(() => {
  const HISTORY_DATES = 5;
  const byId = (id) => document.getElementById(id);
  const [start, cancel, finish, status, history] = [
    "callButton",
    "cancelButton",
    "completeButton",
    "callStatus",
    "otHistory",
  ].map(byId);
  const actions = ["P", "S", "C"];
  let state = null,
    recent = [],
    balances = [],
    busy = false,
    queued = false,
    pendingStartToken = null,
    error = "",
    historyError = "";
  const nyDate = () =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" }).format(
      new Date(),
    );
  let day = nyDate();
  function eligible(scope, department) {
    if (department === "CTA") return true;
    return scope === "Combined" || scope === department;
  }
  const shortDate = date => date.slice(5).replace("-", "/") + "/" + date.slice(2,4);
  function renderHistory() {
    history.replaceChildren();
    if (historyError || !recent.length) {
      history.textContent = historyError || "No completed calls.";
      return;
    }
    for (const [i, group] of [employees.ci,employees.painters,employees.cta].entries()) {
      const cta = i === 2;
      const table = document.createElement("table");
      const head = table.createTHead(), dates = head.insertRow(), labels = head.insertRow();
      function heading(row, value, cols=1, rows=1) {
        const th = document.createElement("th");
        th.textContent = value;
        if(value==="Name") th.className="history-name";
        th.colSpan = cols;
        th.rowSpan = rows;
        th.scope = cols > 1 ? "colgroup" : "col";
        row.append(th);
        return th;
      }
      for (const label of cta ? ["Name"] : ["Seniority","Name","Current OT Hours"])
        heading(dates,label,1,2);
      const days = recent.map(day => {
        heading(dates, shortDate(day.session_date), cta ? 1 : 2);
        if (!cta) heading(labels,"Hours");
        heading(labels,"Action");
        return new Map(day.ot_calls.map(c=>[c.employee_id,c.response]));
      });
      const body = table.createTBody();
      for (const emp of [...group].sort((a,b)=>a.seniority-b.seniority)) {
        const row = body.insertRow();
        if (!cta) row.append(createCell(emp.seniority));
        row.append(createCell(emp.name+(emp.prep ? "*" : ""),"employee-name"));
        if (!cta) row.append(createCell(emp.hours));
        days.forEach((day,j)=>{
          const action=day.get(emp.id);
          const snapshot=balances.find(h=>h.employee_id===emp.id && h.snapshot_date===recent[j].session_date);
          if (!cta) row.append(createCell(snapshot?.[i===0?"ci_ot_hours":"painter_ot_hours"] ?? "—"));
          row.append(actions.includes(action)
            ? createCell(action,"action-"+action.toLowerCase()) : createCell(""));
        });
      }
      const scroll=document.createElement("div");
      scroll.className="history-scroll";
      scroll.tabIndex=0;
      scroll.append(table);
      history.append(departmentHeading(i),scroll);
    }
    const legend=document.createElement("p");
    legend.textContent="* = Prep-booth qualified.   P = Pay, S = Save, C = Charge.";
    history.append(legend);
  }
  function draw() {
    const active = state?.active;
    const ready = !!state && !busy;
    byId("otRetry").hidden = busy || !(error || historyError);
    start.disabled = !ready || !!active || state.inProgress || state.completed;
    cancel.disabled = !ready || !active;
    finish.disabled = cancel.disabled;
    // History spans multiple dates. Only today's completed call belongs on Home.
    const today = nyDate();
    const completedToday = recent.find(call => call.session_date === today);
    const phase = active ? "In Progress" +
      (active.date !== today ? " (started " + shortDate(active.date) + ")" : "") +
      " · " + active.actions.length + " selected"
      : state?.inProgress ? "In Progress · Sign in through Administration to resume"
      : state?.completed ? "Completed"
      : state ? "Not Started · Ready to start a call." : busy ? "Checking…" : "Unavailable";
    status.textContent = "OT Call: " + phase + (error ? " · " + error : "");
    const selections = new Map(
      (active?.actions || completedToday?.ot_calls || []).map((c) => [c.employee_id, c]),
    );
    const roster = new Map(
      Object.values(employees)
        .flat()
        .map((emp) => [emp.id, emp]),
    );
    for (const row of document.querySelectorAll(
      "#callList tr[data-ot-employee]",
    )) {
      const emp = roster.get(Number(row.dataset.otEmployee));
      if (!emp) continue;
      const saved = selections.get(emp.id);
      const cell = row.cells[row.cells.length - 2],
        tc = row.lastElementChild;
      cell.textContent = "—";
      tc.replaceChildren();
      if (active && eligible(active.scope, emp.department)) {
        const select = document.createElement("select");
        select.setAttribute("aria-label", "Action for " + emp.name);
        for (const value of ["", ...actions, "N/C"])
          select.add(new Option(value || "—", value));
        select.value = saved?.response || "";
        select.disabled = !ready;
        const toggle = document.createElement("input");
        toggle.type = "checkbox";
        toggle.className = "ot-switch";
        toggle.setAttribute("role", "switch");
        toggle.setAttribute("aria-label", "Tour change for " + emp.name);
        toggle.checked = !!saved?.tour_change;
        toggle.disabled = !ready || !saved;
        select.onchange = toggle.onchange = () =>
          refresh(() =>
            otCallRequest("ot-call-action", {
              operation: select.value ? "submit" : "clear",
              session_id: active.id,
              employee_id: emp.id,
              response: select.value,
              tour_change: toggle.checked,
            }),
          );
        cell.replaceChildren(select);
        tc.append(toggle);
      } else if (!active) {
        if (saved) {
          const badge = document.createElement("span");
          badge.className =
            "action-badge action-" +
            saved.response.toLowerCase().replace("/", "");
          badge.textContent = saved.response;
          cell.replaceChildren(badge);
        }
        const dot = document.createElement("span");
        dot.className = "tc-dot" + (saved?.tour_change ? " enabled" : "");
        dot.setAttribute("role", "img");
        dot.setAttribute(
          "aria-label",
          saved?.tour_change ? "Tour change" : "No tour change",
        );
        tc.append(dot);
      }
    }
  }
  async function publicStatus() {
    const res = await fetch(SUPABASE_FUNCTIONS_URL + "/ot-public-status", {
      method:"POST", headers:{apikey:SUPABASE_PUBLISHABLE_KEY}, cache:"no-store"
    });
    if (!res.ok) throw Error("Unable to check call status.");
    const { completed, inProgress, today } = await res.json();
    if (typeof completed !== "boolean" || typeof inProgress !== "boolean")
      throw Error("Invalid call status.");
    return {completed,inProgress,today};
  }
  async function refresh(write, reload = false) {
    if (busy) {
      queued = true;
      return;
    }
    busy = true;
    error = "";
    draw();
    try {
      if (write) await write();
    } catch (e) {
      error = e.message;
    }
    try {
      const token = getAdminToken();
      const result = token ? await otCallRequest("ot-call-status") : await publicStatus();
      state = token === getAdminToken() ? result : null;
    } catch (e) {
      state = null;
      error = error || e.message;
    }
    if (reload) await initializeEmployeeDisplay();
    if (!write || reload || !state?.active) {
      try {
        const response = await fetch(
          SUPABASE_REST_URL +
            "/ot_sessions?select=session_date,ot_calls(employee_id,response,tour_change)&status=eq.completed&order=session_date.desc&limit=" +
            HISTORY_DATES,
          { headers: { apikey: SUPABASE_PUBLISHABLE_KEY }, cache: "no-store" },
        );
        if (!response.ok) throw Error();
        recent = await response.json();
        balances = [];
        if (recent.length) {
          // Require an exact completed-day snapshot. Earlier values may predate a reset.
          const result = await fetch(SUPABASE_REST_URL +
            "/employees?select=id,ot_history(employee_id,snapshot_date,ci_ot_hours,painter_ot_hours)" +
            "&active=eq.true&department=in.(CI,Painter)&ot_history.order=snapshot_date.desc" +
            "&ot_history.snapshot_date=in.("+recent.map(d=>d.session_date).join(",")+")&ot_history.limit="+HISTORY_DATES,
            {headers:{apikey:SUPABASE_PUBLISHABLE_KEY},cache:"no-store"});
          if (!result.ok) throw Error();
          balances = (await result.json()).flatMap(emp=>emp.ot_history);
        }
        historyError = "";
      } catch {
        recent = [];
        historyError =
          "Call history unavailable. Reconnect or refresh to retry.";
      }
    }
    busy = false;
    draw();
    renderHistory();
    if (pendingStartToken) {
      const token = pendingStartToken;
      pendingStartToken = null;
      if (token === getAdminToken()) {
        queued = false;
        return startAfterLogin();
      }
    }
    if (queued) {
      queued = false;
      refresh(null, true);
    }
  }
  byId("otRetry").onclick = () => refresh(null, true);

  function startAfterLogin() {
    const token = getAdminToken();
    if (!token) return;
    // A midnight or reconnect refresh may still be in flight.
    if (busy) {
      pendingStartToken = token;
      return;
    }
    return refresh(async () => {
      const current = await otCallRequest("ot-call-status");
      if (token === getAdminToken() && current.active === null && current.completed === false)
        await startOtCall("Combined");
    }, true);
  }
  start.onclick = () => {
    if (start.disabled) return;
    if (getAdminToken()) return refresh(() => startOtCall("Combined"));
    stewardLogin(startAfterLogin);
  };
  finish.onclick = async () => {
    if (!state.active.actions.length) {
      error = "Select at least one action before completing the call.";
      draw();
      return;
    }
    const id = state.active.id;
    if (
      await ask("Complete Call",
        "Complete this call for " +
          state.active.date +
          "? This closes the day for all departments. This cannot be undone.", "✓ Complete Call",
      )
    )
      refresh(() => completeOtCall(id), true);
  };
  cancel.onclick = async () => {
    const id = state.active.id;
    if (await ask("Cancel Call", "Discard all pending selections for "+state.active.date+"? The day will remain available.", "✕ Cancel Call", true))
      refresh(() => cancelOtCall(id), true);
  };
  window.addEventListener("ot-logout", () => {
    pendingStartToken = null;
    state = null;
    error = "";
    draw();
    refresh();
  });
  window.addEventListener("ot-roster", () => {
    draw();
    renderHistory();
  });
  window.addEventListener("ot-refresh", () => refresh());
  window.addEventListener("online", () => refresh(null, true));
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) refresh(null, true);
  });
  function checkDay() {
    const today = nyDate();
    if (day === today) return false;
    day = today;
    // Keep any unfinished session intact. The status endpoint owns its date.
    // A busy refresh queues a full reload, so clear stale badges immediately.
    if (busy) draw();
    refresh(null, true);
    return true;
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !checkDay() && getAdminToken()) refresh(null, true);
  });
  setInterval(() => {
    if (state) getAdminToken();
    checkDay();
  }, 1000);
  refresh();
})();
