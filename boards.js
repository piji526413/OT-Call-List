(() => {
  const el = (id) => document.getElementById(id);
  const visible = (id) => el(id).classList.contains("active");
  const stamp = (value) =>
    new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "long",
      timeZone: "America/New_York",
    }).format(new Date(value));
  async function read(query) {
    const res = await fetch(SUPABASE_REST_URL + "/" + query, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      cache: "no-store",
    });
    if (!res.ok)
      throw Error("Unable to load current information. Please retry.");
    return res.json();
  }
  const holidayCount = 11;
  let list = null,
    names = [],
    people = [],
    dirty = false,
    holidayBusy = false,
    holidayGeneration = 0;
  function drawList() {
    const admin = !!getAdminToken(),
      draft = admin && list && !list.committed;
    el("holidayStart").hidden = !admin || names.length !== holidayCount;
    el("holidaySlot").replaceChildren(
      ...names.map((h) => new Option(h.name, h.slot)),
    );
    if (list) {
      el("holidaySlot").value = String(list.slot);
      el("holidayDate").value = list.work_date;
    }
    el("holidayActions").hidden = !admin || !list;
    el("holidaySave").hidden = el("holidayCommit").hidden = !draft;
    el("holidayEdit").hidden = !list?.committed;
    const area = el("holidayList");
    area.replaceChildren();
    el("holidayState").textContent = list
      ? [
          names.find((h) => h.slot === list.slot)?.name,
          list.work_date,
          list.committed ? "Committed" : "Draft",
          "Updated " + stamp(list.updated_at),
        ].join(" · ")
      : "No published holiday list.";
    if (!list) return;
    const intro = document.createElement("p");
    intro.textContent =
      "P = Pay · S = Save · Blank = Not working. Regular OT hours are unchanged.";
    const table = document.createElement("table");
    const header = table.createTHead().insertRow();
    for (const label of ["Department", "Employee", "Holiday OT"]) {
      const th = document.createElement("th");
      th.textContent = label;
      header.append(th);
    }
    const body = table.createTBody();
    for (const emp of people) {
      const r = body.insertRow(),
        choice = list.choices[emp.id] || "";
      r.append(
        createCell(emp.department),
        createCell(emp.name, "employee-name"),
      );
      const cell = r.insertCell();
      if (!draft) {
        cell.textContent = choice;
        continue;
      }
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Holiday OT for " + emp.name);
      for (const value of ["", "P", "S"]) select.add(new Option(value, value));
      select.value = choice;
      select.onchange = () => {
        if (select.value) list.choices[emp.id] = select.value;
        else delete list.choices[emp.id];
        dirty = true;
        el("holidayNotice").textContent = "Unsaved changes";
      };
      cell.append(select);
    }
    area.append(intro, table);
  }
  async function holiday(operation = "read") {
    if (holidayBusy) return;
    const token = getAdminToken(),
      version = ++holidayGeneration;
    holidayBusy = true;
    el("holidayNotice").textContent = "";
    el("holiday").inert = true;
    try {
      let result;
      if (operation === "read") {
        const [catalog, groups, current] = await Promise.all([
          read("holiday_catalog?select=slot,name&order=slot"),
          loadEmployees(),
          token
            ? otCallRequest("ot-holiday", { operation })
            : read("holiday_ot?select=*&limit=1"),
        ]);
        if (version !== holidayGeneration || token !== getAdminToken()) return;
        names = catalog;
        people = Object.values(groups).flat();
        result = token ? current.list : current[0];
      } else {
        const payload = { operation, revision: list?.revision };
        if (operation === "start")
          Object.assign(payload, {
            slot: Number(el("holidaySlot").value),
            date: el("holidayDate").value,
          });
        if (["commit", "save"].includes(operation))
          payload.choices = list.choices;
        result = (await otCallRequest("ot-holiday", payload)).list;
        if (version !== holidayGeneration || token !== getAdminToken()) return;
      }
      list = result?.revision ? result : null;
      dirty = false;
      drawList();
      if (token && names.length !== holidayCount)
        el("holidayNotice").textContent =
          "The eleven designated holidays have not been configured.";
    } catch (err) {
      el("holidayNotice").textContent = err.message;
    } finally {
      holidayBusy = false;
      el("holiday").inert = false;
    }
  }
  el("holidayStart").onsubmit = (e) => {
    e.preventDefault();
    if (
      !list ||
      confirm(
        "Replace the current list and all selections? There is no history.",
      )
    )
      holiday("start");
  };
  el("holidaySave").onclick = () => holiday("save");
  el("holidayCommit").onclick = () => {
    if (confirm("Publish this holiday list?")) holiday("commit");
  };
  el("holidayEdit").onclick = () => {
    if (confirm("Withdraw the published list until recommitted?"))
      holiday("edit");
  };
  el("holidayRefresh").onclick = () => {
    if (!dirty || confirm("Discard unsaved changes?")) holiday();
  };
  window.addEventListener("beforeunload", (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  let current = null,
    timer,
    generation = 0,
    typing = false,
    saving = false;
  function showBoard(row) {
    clearTimeout(timer);
    current = row && Date.parse(row.expires_at) > Date.now() ? row : null;
    el("assignmentMessage").textContent =
      current?.message || "No current assignment.";
    el("assignmentTime").textContent = current
      ? "Updated " +
        stamp(current.updated_at) +
        " · Visible until midnight New York time"
      : "";
    el("assignmentForm").hidden = !getAdminToken();
    if (!typing) el("assignmentText").value = current?.message || "";
    if (current)
      timer = setTimeout(
        () => showBoard(null),
        Date.parse(current.expires_at) - Date.now() + 1,
      );
  }
  async function assignment(operation = "read") {
    if (saving) return;
    const version = ++generation;
    el("assignmentNotice").textContent = "";
    saving = operation !== "read";
    el("assignmentForm").inert = saving;
    try {
      const row = saving
        ? (
            await otCallRequest("ot-assignment", {
              operation,
              message: el("assignmentText").value,
            })
          ).board
        : (
            await read(
              "ot_assignment?select=message,updated_at,expires_at&limit=1",
            )
          )[0];
      if (version !== generation) return;
      if (saving) typing = false;
      showBoard(row);
    } catch (err) {
      if (version === generation)
        el("assignmentNotice").textContent = err.message;
    } finally {
      if (version === generation) {
        saving = false;
        el("assignmentForm").inert = false;
      }
    }
  }
  el("assignmentText").oninput = () => {
    typing = true;
  };
  el("assignmentForm").onsubmit = (e) => {
    e.preventDefault();
    if (el("assignmentText").value.trim()) assignment("publish");
    else
      el("assignmentNotice").textContent =
        "Enter a message or use Clear message.";
  };
  el("assignmentClear").onclick = () => {
    if (confirm("Clear the public message?")) assignment("clear");
  };
  function refresh() {
    if (visible("holiday") && !dirty) holiday();
    if (visible("assignment")) {
      showBoard(current);
      assignment();
    }
  }
  window.addEventListener("ot-refresh", refresh);
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  window.addEventListener("ot-logout", () => {
    holidayGeneration++;
    generation++;
    dirty = typing = saving = false;
    list = null;
    drawList();
    showBoard(current);
  });
  setInterval(() => {
    if (visible("assignment")) assignment();
    if (visible("holiday") && !getAdminToken()) holiday();
  }, 30000);
})();
