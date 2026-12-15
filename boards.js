(() => {
  const el = (id) => document.getElementById(id);
  const visible = (id) => el(id).classList.contains("active");
  const stamp = (value) =>
    new Intl.DateTimeFormat("en-US", {
      dateStyle: "short",
      timeStyle: "short",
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
  const publish = el("holidaySave");
  const publishLabel = publish.textContent;
  function feedback(message, kind="") {
    const notice = el("holidayNotice");
    notice.className = kind;
    notice.textContent = message;
  }
  function drawList() {
    const final = list?.committed && !list?.pending;
    const admin = !!getAdminToken(),
      draft = admin && list && !final;
    el("holidayManage").hidden = admin;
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
    publish.disabled = !!list?.committed && !dirty;
    el("holidayEdit").hidden = !final;
    const area = el("holidayList");
    area.replaceChildren();
    el("holidayState").textContent = list
      ? [
          names.find((h) => h.slot === list.slot)?.name,
          list.work_date.slice(5).replace("-", "/")+"/"+list.work_date.slice(2,4),

          "Updated " + stamp(list.updated_at) + " New York time",
        ].join(" · ")
      : "No published holiday list.";
    if (!list) return;
    const badge=document.createElement("strong");
    badge.className=final ? "final" : "pending";
    badge.textContent=final ? "Final" : "Pending";
    if (list.committed) el("holidayState").append(" ",badge);
    if (!list.committed) el("holidayNotice").textContent="Only visible to stewards until published.";
    const intro = document.createElement("p");
    intro.textContent =
      "P = Pay · S = Save · — = Not working. Regular OT hours are unchanged.";
    for (const [i,dept] of ["CI","Painter","CTA"].entries()) {
    const table = document.createElement("table");
    const header = table.createTHead().insertRow();
    for (const label of ["Name", "Holiday OT"]) {
      const th = document.createElement("th");
      th.textContent = label;
      header.append(th);
    }
    const body = table.createTBody();
    for (const emp of people.filter(e=>e.department===dept)) {
      const r = body.insertRow(),
        choice = list.choices[emp.id] || "";
      r.append(

        createCell(emp.name, "employee-name"),
      );
      const cell = r.insertCell();
      if (!draft) {
        cell.textContent = choice || "—";
        cell.className = "choice-"+choice;
        continue;
      }
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Holiday OT for " + emp.name);
      for (const value of ["", "P", "S"]) select.add(new Option(value || "—", value));
      select.value = choice;
      select.onchange = () => {
        if (select.value) list.choices[emp.id] = select.value;
        else delete list.choices[emp.id];
        dirty = true;
        publish.disabled = false;
        feedback("Unsaved changes");
      };
      cell.append(select);
    }
    area.append(departmentHeading(i),table);
    }
    area.append(intro);
  }
  async function holiday(operation = "read") {
    if (holidayBusy) return;
    const token = getAdminToken(),
      version = ++holidayGeneration;
    holidayBusy = true;
    const publishing = operation === "save";
    feedback("");
    if (publishing) {
      publish.disabled = true;
      publish.textContent = "Publishing…";
    }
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
      if (publishing && (!result?.revision || !result.committed || !result.pending ||
          !Number.isFinite(Date.parse(result.updated_at)))) {
        throw Error("The server did not confirm publication.");
      }
      list = result?.revision ? result : null;
      dirty = false;
      drawList();
      if (publishing) feedback("Pending Holiday OT list published successfully.", "success");
      if (token && names.length !== holidayCount)
        el("holidayNotice").textContent =
          "The eleven designated holidays have not been configured.";
    } catch (err) {
      if (version !== holidayGeneration) return;
      if (publishing) publish.disabled = false;
      feedback((publishing ? "Publication failed. " : "") + err.message, "failure");
    } finally {
      publish.textContent = publishLabel;
      holidayBusy = false;
      el("holiday").inert = false;
    }
  }
  el("holidayManage").onclick = el("assignmentManage").onclick = stewardLogin;
  el("holidayStart").onsubmit = async e => {
    e.preventDefault();
    if (!list || await ask("Replace Holiday List","Replace the current list and all selections with an empty Pending list for "+el("holidaySlot").selectedOptions[0].text+"? There is no history.","Replace List",true)) holiday("start");
  };
  el("holidaySave").onclick = () => holiday("save");
  el("holidayCommit").onclick = async () => {
    if (await ask("Finalize Holiday List","Mark the list for "+list.work_date+" as Final?","✓ Finalize List")) holiday("commit");
  };
  el("holidayEdit").onclick = async () => {
    if (await ask("Edit Holiday OT","Return the list for "+list.work_date+" to Pending?","✎ Edit List")) holiday("edit");
  };
  let current = null,
    timer,
    generation = 0,
    typing = false,
    saving = false;
  function showBoard(row) {
    clearTimeout(timer);
    el("assignmentDate").textContent=el("currentDate").textContent;
    el("assignmentManage").hidden=!!getAdminToken();
    current = row && Date.parse(row.expires_at) > Date.now() ? row : null;
    el("published").hidden=!current;
    el("assignmentMessage").textContent =
      current?.message || "No current assignment.";
    el("assignmentTime").textContent = current
      ? "Updated " +
        stamp(current.updated_at)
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
  el("assignmentClear").onclick = async () => {
    if (await ask("Clear Assignment","Remove the published assignment for everyone?", "✕ Clear Message",true)) assignment("clear");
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
    feedback("");
    drawList();
    showBoard(current);
  });
  setInterval(() => {
    if (visible("assignment")) assignment();
    if (visible("holiday") && !getAdminToken()) holiday();
  }, 30000);
})();
