(function (window) {
  "use strict";

  // Replaces the browser list of single-choice <select> elements. The element stays in place: it keeps the value,
  // the label and the change events, so pages read and fill it as usual.
  // <optgroup> becomes a titled group, and `data-detail` on an option shows a note on the right.
  const SEARCH_FROM = 9;
  const GAP = 6;
  const EDGE = 8;
  const MAX_HEIGHT = 440;
  const COMFORTABLE_HEIGHT = 260;
  const SEARCH_WIDTH = 280;
  const TYPING_PAUSE_MS = 700;
  const OPENING_KEYS = ["Enter", " ", "ArrowDown", "ArrowUp", "F4"];

  const SEARCH_ICON = '<svg class="nz-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';

  const FRENCH = { choice: "Choix", empty: "Aucun résultat", search: "Rechercher" };
  const ENGLISH = { choice: "Choice", empty: "No results", search: "Search" };

  const root = document.documentElement;
  const defaultTexts = () => ((root.getAttribute("lang") || "en").toLowerCase().startsWith("fr") ? FRENCH : ENGLISH);
  let texts = ENGLISH;
  let dispose = null;
  let current = null;
  let pressed = null;

  /** Lowercase text without accents, so "ete" finds "Été". */
  const searchable = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  /** @returns {boolean} whether every word of `query` appears in `text`. */
  function matchesSearch(text, query) {
    const target = searchable(text);
    return searchable(query).split(/\s+/).every((word) => target.includes(word));
  }

  function element(tag, className, text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    return node;
  }

  function nameOf(select) {
    const label = select.labels?.[0];
    // A label around the field also contains the text of its options.
    const text = label?.contains(select) ? label.firstChild.textContent : label?.textContent;
    return select.getAttribute("aria-label") || text?.trim() || texts.choice;
  }

  // A panel outside an open dialog is inert, and a click outside a floating card closes the card.
  const containerOf = (select) => select.closest("dialog, .nz-floating-card") ?? document.body;

  function openMenu(select) {
    const options = [...select.options].filter((option) => !option.hidden);
    if (!options.length) return;

    const hasSearch = options.length >= SEARCH_FROM;
    const panel = element("div", "nz-select-menu");
    panel.popover = "manual";
    const list = element("div", "nz-select-menu-list");
    list.id = "nz-select-menu-list";
    list.tabIndex = -1;
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", nameOf(select));
    const empty = element("p", "nz-select-menu-empty", texts.empty);
    empty.setAttribute("role", "status");
    empty.hidden = true;

    const rows = [];
    const groups = [];
    function addRow(option, parent) {
      const node = element("div", "nz-select-menu-option");
      node.id = "nz-select-menu-option-" + rows.length;
      node.setAttribute("role", "option");
      node.setAttribute("aria-selected", String(option.selected));
      if (option.disabled) node.setAttribute("aria-disabled", "true");
      node.append(element("span", "", option.label));
      if (option.dataset.detail) node.append(element("small", "", option.dataset.detail));
      rows.push({ node, option, text: option.label + " " + (option.dataset.detail ?? "") });
      parent.append(node);
    }
    for (const child of select.children) {
      if (child.tagName !== "OPTGROUP") {
        if (options.includes(child)) addRow(child, list);
        continue;
      }
      const group = element("div", "nz-select-menu-group");
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", child.label);
      const title = element("div", "nz-select-menu-title", child.label);
      title.setAttribute("aria-hidden", "true");
      group.append(title);
      for (const option of child.children) if (options.includes(option)) addRow(option, group);
      groups.push(group);
      list.append(group);
    }

    let search = null;
    if (hasSearch) {
      const field = element("label", "nz-select-menu-search");
      field.innerHTML = SEARCH_ICON;
      search = element("input", "");
      search.type = "text";
      search.placeholder = texts.search;
      search.autocomplete = "off";
      search.spellcheck = false;
      for (const [name, value] of Object.entries({
        role: "combobox", "aria-label": texts.search + " : " + nameOf(select), "aria-expanded": "true",
        "aria-controls": list.id, "aria-autocomplete": "list", enterkeyhint: "done",
      })) search.setAttribute(name, value);
      field.append(search);
      panel.append(field);
    }
    panel.append(list, empty);

    let active = null;
    const available = () => rows.filter(({ node, option }) => !node.hidden && !option.disabled);
    function activate(row) {
      active?.node.removeAttribute("data-active");
      active = row ?? null;
      for (const target of [list, search]) {
        if (active) target?.setAttribute("aria-activedescendant", active.node.id);
        else target?.removeAttribute("aria-activedescendant");
      }
      if (!active) return;
      active.node.dataset.active = "";
      active.node.scrollIntoView({ block: "nearest" });
    }
    function move(step) {
      const choices = available();
      const index = choices.indexOf(active) + step;
      activate(choices[Math.max(0, Math.min(choices.length - 1, index))]);
    }

    function place() {
      const field = select.getBoundingClientRect();
      const view = window.visualViewport;
      const top = view?.offsetTop ?? 0;
      const height = view?.height ?? window.innerHeight;
      const below = top + height - field.bottom - GAP - EDGE;
      const above = field.top - top - GAP - EDGE;
      const upwards = below < Math.min(COMFORTABLE_HEIGHT, panel.scrollHeight) && above > below;
      panel.style.minWidth = Math.max(field.width, hasSearch ? SEARCH_WIDTH : 0) + "px";
      panel.style.maxHeight = Math.min(MAX_HEIGHT, Math.max(0, upwards ? above : below)) + "px";
      panel.style.top = upwards ? "auto" : field.bottom + GAP + "px";
      panel.style.bottom = upwards ? window.innerHeight - field.top + GAP + "px" : "auto";
      const lastLeft = document.documentElement.clientWidth - panel.offsetWidth - EDGE;
      panel.style.left = Math.max(EDGE, Math.min(field.left, lastLeft)) + "px";
    }
    function onScroll(event) {
      if (!panel.contains(event.target)) place();
    }

    function close(restoreFocus = true) {
      if (current?.select !== select) return;
      current = null;
      select.removeAttribute("aria-expanded");
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      if (restoreFocus) select.focus({ preventScroll: true });
      panel.remove();
    }
    function choose(row) {
      if (!row || row.option.disabled) return;
      // The page may have refilled the field while the list was open.
      const changed = row.option.isConnected && !row.option.selected;
      if (changed) row.option.selected = true;
      close();
      if (!changed) return;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }

    let typed = "";
    let typedAt = 0;
    // Without a search field, letters jump to the matching choice, as in a browser list.
    function jumpTo(letter) {
      const now = Date.now();
      typed = now - typedAt > TYPING_PAUSE_MS ? letter : typed + letter;
      typedAt = now;
      const match = available().find(({ option }) => searchable(option.label).startsWith(searchable(typed)));
      if (match) activate(match);
    }
    function onKey(event) {
      // Keys of the list must not reach the shortcuts of the page.
      event.stopPropagation();
      if (event.isComposing) return;
      const { key } = event;
      if (key === "Tab") return close();
      if (key === "ArrowDown") move(1);
      else if (key === "ArrowUp") move(-1);
      else if (key === "PageDown") move(8);
      else if (key === "PageUp") move(-8);
      else if (key === "Escape") close();
      else if (key === "Enter" || (key === " " && !hasSearch)) choose(active);
      else if (key === "Home" && !hasSearch) move(-rows.length);
      else if (key === "End" && !hasSearch) move(rows.length);
      else if (!hasSearch && key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) jumpTo(key);
      else return;
      event.preventDefault();
    }

    panel.addEventListener("keydown", onKey);
    // Typing a search is not an edit of the form around the field.
    for (const name of ["input", "change"]) panel.addEventListener(name, (event) => event.stopPropagation());
    search?.addEventListener("input", () => {
      for (const row of rows) row.node.hidden = !matchesSearch(row.text, search.value.trim());
      for (const group of groups) group.hidden = !group.querySelector(".nz-select-menu-option:not([hidden])");
      empty.hidden = rows.some(({ node }) => !node.hidden);
      activate(available()[0]);
    });
    panel.addEventListener("mousedown", (event) => {
      if (event.target !== search) event.preventDefault();
    });
    panel.addEventListener("pointermove", (event) => {
      const row = available().find(({ node }) => node.contains(event.target));
      if (row && row !== active) activate(row);
    });
    list.addEventListener("click", (event) => choose(rows.find(({ node }) => node.contains(event.target))));
    panel.addEventListener("focusout", ({ relatedTarget }) => {
      if (relatedTarget !== select && !panel.contains(relatedTarget)) close(false);
    });

    current?.close(false);
    current = { select, panel, close };
    containerOf(select).append(panel);
    panel.showPopover();
    select.setAttribute("aria-expanded", "true");
    place();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    // On a phone, the keyboard would hide the list before the owner asks for a search.
    const focusSearch = search && matchMedia("(hover: hover)").matches;
    (focusSearch ? search : list).focus({ preventScroll: true });
    activate(rows.find(({ option }) => option.selected && !option.disabled) ?? available()[0]);
  }

  const fieldOf = (event) => {
    const select = event.target.closest?.("select");
    return select && !select.disabled && !select.hasAttribute("data-native") && !select.multiple && select.size <= 1 ? select : null;
  };

  /**
   * Handles every single-choice select of the page, including those added later. Call once.
   * Add `data-native` to a select to keep the browser list. Returns a cleanup function.
   */
  function initializeSelectMenus(options = {}) {
    if (dispose) return dispose;
    texts = { ...defaultTexts(), ...options.labels };
    const controller = new AbortController();
    const { signal } = controller;
    root.setAttribute("data-nz-select-menus", "");
    document.addEventListener("pointerdown", (event) => {
      if (current && event.target !== current.select && !current.panel.contains(event.target)) current.close(false);
    }, { capture: true, signal });
    document.addEventListener("mousedown", (event) => {
      pressed = event.button === 0 ? fieldOf(event) : null;
      if (!pressed) return;
      event.preventDefault();
      if (current?.select !== pressed) pressed.focus({ preventScroll: true });
    }, { signal });
    document.addEventListener("click", (event) => {
      const select = fieldOf(event);
      // A click on the label also reaches the field: it only moves the focus.
      if (!select || select !== pressed) return;
      pressed = null;
      if (current?.select === select) current.close();
      else openMenu(select);
    }, { signal });
    document.addEventListener("keydown", (event) => {
      const select = fieldOf(event);
      if (!select || event.defaultPrevented || event.ctrlKey || event.metaKey || !OPENING_KEYS.includes(event.key)) return;
      event.preventDefault();
      openMenu(select);
    }, { signal });
    window.addEventListener("hashchange", () => current?.close(false), { signal });

    dispose = () => {
      current?.close(false);
      controller.abort();
      root.removeAttribute("data-nz-select-menus");
      dispose = null;
    };
    return dispose;
  }

  window.nicolabzSelectMenu = { initializeSelectMenus, matchesSearch };
})(window);
