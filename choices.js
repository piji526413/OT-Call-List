// Keep native selects as the form model and assistive-technology fallback.
// Use one non-modal listbox for pointer and keyboard activation on all pages.
(() => {
  const list = document.createElement("div");
  list.id = "otChoices";
  list.tabIndex = -1;
  list.setAttribute("role", "listbox");
  list.hidden = true;
  document.body.append(list);
  let owner,
    items,
    cursor,
    prefix = "",
    timer;
  function close(restore = true) {
    if (!owner) return;
    const previous = owner;
    owner = null;
    previous.removeAttribute("aria-expanded");
    previous.removeAttribute("aria-controls");
    list.hidden = true;
    list.replaceChildren();
    prefix = "";
    if (restore && previous.isConnected)
      previous.focus({ preventScroll: true });
  }
  function highlight(pos) {
    if (!items.length) return;
    cursor = Math.min(items.length - 1, Math.max(0, pos));
    const item = items[cursor];
    list.querySelector(".highlight")?.classList.remove("highlight");
    item.classList.add("highlight");
    list.setAttribute("aria-activedescendant", item.id);
    item.scrollIntoView({ block: "nearest" });
  }
  function open(select) {
    close(false);
    if (!select.options.length) return;
    owner = select;
    const label = select.labels?.[0]?.cloneNode(true);
    label?.querySelector("select")?.remove();
    list.setAttribute(
      "aria-label",
      select.getAttribute("aria-label") ||
        label?.textContent.trim() ||
        "Options",
    );
    select.setAttribute("aria-controls", list.id);
    select.setAttribute("aria-expanded", "true");
    let group;
    for (const option of select.options) {
      if (option.hidden) continue;
      if (
        option.parentNode.tagName === "OPTGROUP" &&
        group !== option.parentNode
      ) {
        group = option.parentNode;
        const heading = document.createElement("div");
        heading.className = "group";
        heading.textContent = group.label;
        list.append(heading);
      }
      const el = document.createElement("div");
      el.setAttribute("role", "option");
      el.id = "choice-" + option.index;
      el.dataset.index = option.index;
      el.textContent = option.label || "—";
      el.setAttribute("aria-selected", String(option.selected));
      if (option.matches(":disabled")) el.setAttribute("aria-disabled", "true");
      list.append(el);
    }
    items = [...list.querySelectorAll("[role=option]:not([aria-disabled])")];
    if (!items.length) return close();
    const box = select.getBoundingClientRect();
    const above =
      innerHeight - box.bottom < 190 && box.top > innerHeight - box.bottom;
    Object.assign(list.style, {
      width: Math.min(innerWidth - 16, Math.max(box.width, 180)) + "px",
      top: above ? "auto" : box.bottom + 3 + "px",
      bottom: above ? innerHeight - box.top + 3 + "px" : "auto",
      maxHeight:
        Math.min(320, (above ? box.top : innerHeight - box.bottom) - 12) + "px",
    });
    list.hidden = false;
    list.style.left =
      Math.max(8, Math.min(box.left, innerWidth - list.offsetWidth - 8)) + "px";
    list.focus({ preventScroll: true });
    highlight(
      items.findIndex((el) => el.getAttribute("aria-selected") === "true"),
    );
  }
  function choose(el) {
    const select = owner;
    if (!select || !el || el.hasAttribute("aria-disabled")) return;
    const index = Number(el.dataset.index);
    close();
    if (
      !select.isConnected ||
      select.disabled ||
      select.selectedIndex === index
    )
      return;
    select.selectedIndex = index;
    for (const type of ["input", "change"])
      select.dispatchEvent(new Event(type, { bubbles: true }));
  }
  const single = (el) =>
    el instanceof HTMLSelectElement &&
    !el.multiple &&
    el.size <= 1 &&
    !el.matches(":disabled");
  document.addEventListener("pointerdown", (e) => {
    if (!list.contains(e.target) && owner !== e.target) close(false);
  });
  document.addEventListener("mousedown", (e) => {
    if (single(e.target) && e.button === 0) e.preventDefault();
  });
  document.addEventListener("click", (e) => {
    if (single(e.target)) {
      e.preventDefault();
      if (owner === e.target) close();
      else open(e.target);
    } else if (list.contains(e.target))
      choose(e.target.closest("[role=option]"));
  });
  document.addEventListener("keydown", (e) => {
    if (
      single(e.target) &&
      ["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)
    ) {
      e.preventDefault();
      open(e.target);
      return;
    }
    if (!owner || e.target !== list) return;
    if (e.key === "Tab") {
      close();
      return;
    }
    e.preventDefault();
    if (e.key === "Escape") return close();
    if (e.key === "Enter" || e.key === " ") return choose(items[cursor]);
    if (e.key === "Home") return highlight(0);
    if (e.key === "End") return highlight(items.length - 1);
    if (e.key === "ArrowUp" || e.key === "ArrowDown")
      return highlight(cursor + (e.key === "ArrowUp" ? -1 : 1));
    if (e.key.length === 1) {
      clearTimeout(timer);
      prefix += e.key.toLowerCase();
      timer = setTimeout(() => (prefix = ""), 700);
      const match = items.findIndex((el) =>
        el.textContent.toLowerCase().startsWith(prefix),
      );
      if (match >= 0) highlight(match);
    }
  });
  list.addEventListener("focusout", () => close(false));
  window.addEventListener("resize", () => close(false));
  window.addEventListener(
    "scroll",
    (e) => {
      if (!list.contains(e.target)) close(false);
    },
    true,
  );
  new MutationObserver(() => {
    if (owner && (!owner.isConnected || owner.disabled)) close(false);
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled"],
  });
})();
