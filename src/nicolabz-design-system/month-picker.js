(function (global) {
  "use strict";

  const YEARS_PER_PAGE = 12;
  const SWIPE_DISTANCE = 50;
  const instances = new WeakMap();
  let nextId = 0;

  function parseMonth(value) {
    if (typeof value !== "string" || !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(value) || value < "0001-01") {
      throw new RangeError("Expected an ISO month (YYYY-MM).");
    }
    const [year, month] = value.split("-").map(Number);
    return year * 12 + month - 1;
  }

  // Months are compared and shifted as a single index to avoid date and DST arithmetic.
  function toMonth(index) {
    const year = String(Math.floor(index / 12)).padStart(4, "0");
    return `${year}-${String((index % 12) + 1).padStart(2, "0")}`;
  }

  function addMonths(value, amount) {
    return toMonth(parseMonth(value) + amount);
  }

  function currentMonth() {
    const now = new Date();
    return toMonth(now.getFullYear() * 12 + now.getMonth());
  }

  const translations = {
    en: { group: "Month navigation", previous: "Previous month", next: "Next month", month: "Choose month", year: "Choose year", previousPage: "Previous page", nextPage: "Next page", today: "Current month" },
    fr: { group: "Navigation mensuelle", previous: "Mois précédent", next: "Mois suivant", month: "Choisir le mois", year: "Choisir l’année", previousPage: "Page précédente", nextPage: "Page suivante", today: "Mois en cours" }
  };

  function initializeMonthPicker(container, options = {}) {
    if (!container || !container.classList.contains("nz-month-picker")) throw new TypeError("Month picker requires an nz-month-picker container.");
    if (instances.has(container)) return instances.get(container);
    const doc = container.ownerDocument;
    const locale = options.locale || doc.documentElement.lang || "en";
    const labels = { ...translations[locale.startsWith("fr") ? "fr" : "en"], ...options.labels };
    const min = parseMonth(options.min || "1900-01");
    const max = parseMonth(options.max || "2100-12");
    if (min > max) throw new RangeError("Month picker bounds must be ordered.");
    const today = parseMonth(options.today || currentMonth());
    const inRange = (index) => index >= min && index <= max;
    let selected = parseMonth(options.value || toMonth(Math.min(max, Math.max(min, today))));
    if (!inRange(selected)) throw new RangeError("Month picker value is out of range.");
    let mode = null;
    let page = 0;
    const panelId = `nz-month-picker-${++nextId}`;
    const listeners = new AbortController();
    const monthFormat = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC", calendar: "gregory" });
    const monthName = (month) => {
      const name = monthFormat.format(new Date(Date.UTC(2000, month, 1)));
      return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
    };
    const yearOf = (index) => Math.floor(index / 12);

    function on(node, event, callback, config) {
      node.addEventListener(event, callback, { ...config, signal: listeners.signal });
    }

    function button(className, text, label) {
      const node = doc.createElement("button");
      node.type = "button";
      node.className = `nz-button nz-button-ghost ${className}`.trim();
      node.textContent = text;
      if (label) node.setAttribute("aria-label", label);
      return node;
    }

    const arrow = (text, label) => button("nz-icon-button nz-month-picker-arrow", text, label);

    function trigger() {
      const node = button("nz-month-picker-trigger", "");
      node.setAttribute("aria-expanded", "false");
      node.setAttribute("aria-controls", panelId);
      return node;
    }

    const bar = doc.createElement("div");
    bar.className = "nz-month-picker-bar";
    const previous = arrow("‹", labels.previous);
    const next = arrow("›", labels.next);
    const triggers = { month: trigger(), year: trigger() };
    bar.append(previous, triggers.month, triggers.year, next);
    const panel = doc.createElement("div");
    panel.className = "nz-month-picker-panel";
    panel.id = panelId;
    panel.hidden = true;
    container.setAttribute("role", "group");
    if (!container.hasAttribute("aria-label")) container.setAttribute("aria-label", labels.group);
    container.replaceChildren(bar, panel);

    function render() {
      const month = monthName(selected % 12);
      const year = String(yearOf(selected));
      triggers.month.textContent = month;
      triggers.year.textContent = year;
      triggers.month.setAttribute("aria-label", `${labels.month} : ${month}`);
      triggers.year.setAttribute("aria-label", `${labels.year} : ${year}`);
      previous.disabled = selected <= min;
      next.disabled = selected >= max;
    }

    function close(restoreFocus = false) {
      if (!mode) return;
      const opener = triggers[mode];
      mode = null;
      opener.setAttribute("aria-expanded", "false");
      panel.hidden = true;
      if (restoreFocus) opener.focus();
    }

    function select(index) {
      const target = Math.min(max, Math.max(min, index));
      const changed = target !== selected;
      selected = target;
      render();
      if (changed) {
        container.dispatchEvent(new CustomEvent("nz-month-change", { bubbles: true, detail: { value: toMonth(selected) } }));
      }
    }

    function choices() {
      if (mode === "month") {
        return Array.from({ length: 12 }, (_, month) => ({ text: monthName(month), index: page * 12 + month, disabled: !inRange(page * 12 + month) }));
      }
      return Array.from({ length: YEARS_PER_PAGE }, (_, offset) => {
        const year = page + offset;
        return { text: String(year), index: year * 12 + (selected % 12), disabled: year < yearOf(min) || year > yearOf(max) };
      });
    }

    function renderPanel(focusTarget) {
      const step = mode === "month" ? 1 : YEARS_PER_PAGE;
      const pages = doc.createElement("div");
      pages.className = "nz-month-picker-pages";
      const caption = doc.createElement("strong");
      caption.setAttribute("aria-live", "polite");
      caption.textContent = mode === "month" ? String(page) : `${page} – ${page + step - 1}`;
      const back = arrow("‹", labels.previousPage);
      const forward = arrow("›", labels.nextPage);
      back.disabled = page <= yearOf(min);
      forward.disabled = page + step > yearOf(max);
      back.addEventListener("click", () => { page -= step; renderPanel("back"); });
      forward.addEventListener("click", () => { page += step; renderPanel("forward"); });
      pages.append(back, caption, forward);

      const grid = doc.createElement("div");
      grid.className = "nz-month-picker-grid";
      for (const choice of choices()) {
        const node = button("", choice.text);
        node.disabled = choice.disabled;
        node.setAttribute("aria-pressed", String(choice.index === selected));
        node.addEventListener("click", () => { close(true); select(choice.index); });
        grid.append(node);
      }
      const now = button("nz-control-sm", labels.today);
      now.disabled = !inRange(today);
      now.addEventListener("click", () => { close(true); select(today); });
      panel.replaceChildren(pages, grid, now);

      const paging = focusTarget === "back" ? back : focusTarget === "forward" ? forward : null;
      const target = paging && !paging.disabled ? paging
        : grid.querySelector('[aria-pressed="true"]:enabled') || grid.querySelector("button:enabled");
      target?.focus({ preventScroll: true });
    }

    function open(nextMode) {
      const reopened = mode === nextMode;
      close();
      if (reopened) return;
      mode = nextMode;
      const year = yearOf(selected);
      page = mode === "month" ? year : Math.max(1, year - 4);
      triggers[mode].setAttribute("aria-expanded", "true");
      panel.hidden = false;
      renderPanel();
    }

    on(previous, "click", () => { close(); select(selected - 1); });
    on(next, "click", () => { close(); select(selected + 1); });
    on(triggers.month, "click", () => open("month"));
    on(triggers.year, "click", () => open("year"));
    on(container, "keydown", (event) => {
      if (event.key !== "Escape" || !mode) return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    });
    // Paging replaces the clicked button, so rely on the event path instead of contains().
    on(doc, "click", (event) => { if (!event.composedPath().includes(container)) close(); });
    on(doc, "focusin", (event) => { if (!container.contains(event.target)) close(); });

    let swipeStart = null;
    on(bar, "touchstart", (event) => { swipeStart = event.touches.length === 1 ? event.touches[0] : null; }, { passive: true });
    on(bar, "touchcancel", () => { swipeStart = null; });
    on(bar, "touchend", (event) => {
      if (!swipeStart) return;
      const dx = event.changedTouches[0].clientX - swipeStart.clientX;
      const dy = event.changedTouches[0].clientY - swipeStart.clientY;
      swipeStart = null;
      if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      close();
      select(selected + (dx < 0 ? 1 : -1));
    }, { passive: true });

    const api = {
      getValue: () => toMonth(selected),
      setValue(value) {
        const index = parseMonth(value);
        if (!inRange(index)) throw new RangeError("Month picker value is out of range.");
        close();
        selected = index;
        render();
      },
      destroy() {
        listeners.abort();
        container.replaceChildren();
        instances.delete(container);
      }
    };
    render();
    instances.set(container, api);
    return api;
  }

  const api = { initializeMonthPicker, parseMonth, toMonth, addMonths };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.nicolabzMonthPicker = api;
})(globalThis);
