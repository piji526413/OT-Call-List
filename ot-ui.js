(() => {
  const HISTORY_DATES = 3;
  const byId = (id) => document.getElementById(id);
  const [scope, start, cancel, finish, status, history] = [
    "callScope",
    "callButton",
    "cancelButton",
    "completeButton",
    "callStatus",
    "otHistory",
  ].map(byId);
  const actions = ["P", "S", "C"];
  let state = null,
    recent = [],
    busy = false,
    queued = false,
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
  function renderHistory() {
    history.replaceChildren();
    if (historyError || !recent.length) {
      history.textContent = historyError || "No completed calls.";
      return;
    }
    const table = document.createElement("table");
    const head = table.createTHead(),
      dates = head.insertRow(),
      labels = head.insertRow();
    function heading(row, value, span = 1, height = 1, cls = "") {
      const th = document.createElement("th");
      th.textContent = value;
      th.colSpan = span;
      th.rowSpan = height;
      th.className = cls;
      th.scope = span > 1 ? "colgroup" : "col";
      row.append(th);
    }
    for (const label of ["Department", "Name", "Current OT hours"])
      heading(dates, label, 1, 2);
    const entries = recent.map((session) => {
      heading(dates, session.session_date, 3);
      for (const a of actions)
        heading(labels, a, 1, 1, "action-" + a.toLowerCase());
      return new Map(session.ot_calls.map((c) => [c.employee_id, c.response]));
    });
    const body = table.createTBody();
    for (const emp of [
      ...sortEmployees(employees.ci),
      ...sortEmployees(employees.painters),
    ]) {
      const row = body.insertRow();
      row.append(
        createCell(emp.department),
        createCell(emp.name, "employee-name"),
        createCell(emp.hours),
      );
      for (const date of entries)
        for (const a of actions)
          row.append(
            date.get(emp.id) === a
              ? createCell(a, "action-" + a.toLowerCase())
              : createCell(""),
          );
    }
    history.append(table);
  }
  function draw() {
    const active = state?.active;
    const ready = !!state && !busy;
    byId("otRetry").hidden = busy || !(error || historyError);
    if (active) scope.value = active.scope;
    scope.disabled = !ready || !!active || state.completed;
    start.disabled = scope.disabled || !scope.value;
    cancel.disabled = !ready || !active;
    finish.disabled = cancel.disabled || !active?.actions.length;
    const last = recent[0];
    status.textContent = busy
      ? "Checking call status…"
      : error ||
        (active
          ? active.date +
            " · " +
            active.scope +
            " · " +
            active.actions.length +
            " selected"
          : (state?.completed
              ? "Call completed today"
              : state
                ? "Ready to call"
                : "Sign in through Administration to manage calls.") +
            (last ? " · Showing results for " + last.session_date : ""));
    const selections = new Map(
      (active?.actions || last?.ot_calls || []).map((c) => [c.employee_id, c]),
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
      const result = token ? await otCallRequest("ot-call-status") : null;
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
    if (queued) {
      queued = false;
      refresh(null, true);
    }
  }
  byId("otRetry").onclick = () => refresh(null, true);
  scope.onchange = draw;
  start.onclick = () => refresh(() => startOtCall(scope.value));
  finish.onclick = () => {
    const id = state.active.id;
    if (
      confirm(
        "Complete this call for " +
          state.active.date +
          "? This closes the day for all departments.",
      )
    )
      refresh(() => completeOtCall(id), true);
  };
  cancel.onclick = () => {
    const id = state.active.id;
    if (confirm("Cancel this call and discard all pending selections?"))
      refresh(() => cancelOtCall(id));
  };
  window.addEventListener("ot-logout", () => {
    state = null;
    error = "";
    draw();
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
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && getAdminToken()) refresh(null, true);
  });
  setInterval(() => {
    if (state) getAdminToken();
    if (day !== nyDate()) {
      day = nyDate();
      refresh();
    }
  }, 1000);
  refresh();
})();
