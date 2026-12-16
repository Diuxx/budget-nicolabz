(function (global) {
  "use strict";

  const DEFAULT_MIN = "1900-01-01";
  const DEFAULT_MAX = "2100-12-31";
  const DAY_MS = 86400000;
  const instances = new WeakMap();
  let nextId = 0;

  // Use UTC for civil date arithmetic, not elapsed local time across DST.
  function dateFromParts(year, month, day) {
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    return date;
  }

  function toISO(date) {
    return date.toISOString().slice(0, 10);
  }

  function parseDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new RangeError("Expected an ISO date (YYYY-MM-DD).");
    }
    const [year, month, day] = value.split("-").map(Number);
    const date = dateFromParts(year, month, day);
    if (year < 1 || toISO(date) !== value) throw new RangeError("Invalid calendar date.");
    return date;
  }

  function localToday() {
    const now = new Date();
    return toISO(dateFromParts(now.getFullYear(), now.getMonth() + 1, now.getDate()));
  }

  function addDays(date, amount) {
    return new Date(date.getTime() + amount * DAY_MS);
  }

  function weekStart(date) {
    return addDays(date, -((date.getUTCDay() + 6) % 7));
  }

  function moveToMonth(date, year, month) {
    const first = dateFromParts(year, month, 1);
    const last = dateFromParts(first.getUTCFullYear(), first.getUTCMonth() + 2, 0);
    return dateFromParts(first.getUTCFullYear(), first.getUTCMonth() + 1,
      Math.min(date.getUTCDate(), last.getUTCDate()));
  }

  function addMonths(date, amount) {
    return moveToMonth(date, date.getUTCFullYear(), date.getUTCMonth() + 1 + amount);
  }

  function periodDays(date, mode) {
    if (mode === "week") {
      const first = weekStart(date);
      return Array.from({ length: 7 }, (_, index) => addDays(first, index));
    }
    if (mode !== "month") throw new RangeError("Calendar mode must be week or month.");
    const first = weekStart(dateFromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
    // Six rows keep the month view stable when browsing.
    return Array.from({ length: 42 }, (_, index) => addDays(first, index));
  }

  function clampDate(date, min, max) {
    return date < min ? min : date > max ? max : date;
  }

  const translations = {
    en: { week: "Week", month: "Month", year: "Year", today: "Today", previous: "Previous period", next: "Next period", view: "Calendar view", calendar: "Calendar" },
    fr: { week: "Semaine", month: "Mois", year: "Année", today: "Aujourd’hui", previous: "Période précédente", next: "Période suivante", view: "Vue du calendrier", calendar: "Calendrier" }
  };

  function initializeCalendar(container, options = {}) {
    if (!container || !container.classList.contains("nz-calendar")) throw new TypeError("Calendar requires an nz-calendar container.");
    if (instances.has(container)) return instances.get(container);
    const doc = container.ownerDocument;
    const locale = options.locale || doc.documentElement.lang || "en";
    const labels = { ...translations[locale.startsWith("fr") ? "fr" : "en"], ...options.labels };
    const mode = options.mode || "week";
    if (!["week", "month"].includes(mode)) throw new RangeError("Calendar mode must be week or month.");
    const min = parseDate(options.min || DEFAULT_MIN);
    const max = parseDate(options.max || DEFAULT_MAX);
    // Keep room for adjacent days in the month/week grid and bound the year selector.
    if (min > max || min.getUTCFullYear() < 2 || max.getUTCFullYear() > 9998) {
      throw new RangeError("Calendar bounds must be ordered dates in years 0002–9998.");
    }
    const today = parseDate(options.today || localToday());
    if (options.value != null && typeof options.value !== "string") throw new TypeError("Calendar value must be an ISO date.");
    const initial = options.value == null ? null : parseDate(options.value);
    if (initial && (initial < min || initial > max)) throw new RangeError("Calendar value is out of range.");
    let selected = initial;
    let cursor = clampDate(initial || today, min, max);
    let view = mode;
    const instanceId = `nz-calendar-${++nextId}`;
    const listeners = new AbortController();
    const format = (config) => new Intl.DateTimeFormat(locale, { ...config, timeZone: "UTC", calendar: "gregory" });
    const fullDate = format({ dateStyle: "full" });
    const monthName = format({ month: "long" });
    const monthYear = format({ month: "long", year: "numeric" });
    const shortDate = format({ day: "numeric", month: "short", year: "numeric" });
    const weekday = format({ weekday: "short" });
    const fullWeekday = format({ weekday: "long" });
    const numeral = new Intl.NumberFormat(locale, { useGrouping: false });

    function element(tag, className, text) {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function button(className, text, label) {
      const node = element("button", className, text);
      node.type = "button";
      if (label) node.setAttribute("aria-label", label);
      return node;
    }

    function on(node, event, callback) {
      node.addEventListener(event, callback, { signal: listeners.signal });
    }

    const toolbar = element("div", "nz-calendar-toolbar");
    const segmented = element("fieldset", "nz-segmented-control");
    const legend = element("legend", "nz-segmented-legend", labels.view);
    segmented.append(legend);
    const modeInputs = new Map();
    for (const value of ["week", "month"]) {
      const label = element("label");
      const input = element("input");
      input.type = "radio";
      input.name = instanceId + "-view";
      input.value = value;
      input.checked = value === view;
      label.append(input, element("span", "", labels[value]));
      segmented.append(label);
      modeInputs.set(value, input);
      on(input, "change", () => { if (input.checked) setMode(value); });
    }
    const todayButton = button("nz-button nz-button-ghost nz-control-sm", labels.today);
    todayButton.disabled = today < min || today > max;
    toolbar.append(segmented, todayButton);

    const header = element("div", "nz-calendar-header");
    const period = element("span", "nz-calendar-period");
    period.id = instanceId + "-period";
    period.setAttribute("aria-live", "polite");
    const navButton = (text, label) => button("nz-button nz-button-secondary nz-icon-button nz-control-sm", text, label);
    const previous = navButton("‹", labels.previous);
    const next = navButton("›", labels.next);
    header.append(previous, period, next);

    const jumps = element("div", "nz-calendar-jump nz-form-panel");
    function createSelect(labelText) {
      const label = element("label", "", labelText);
      const select = element("select", "nz-control-sm");
      label.append(select);
      jumps.append(label);
      return select;
    }
    const monthSelect = createSelect(labels.month);
    for (let month = 1; month <= 12; month += 1) {
      const option = element("option", "", monthName.format(dateFromParts(2000, month, 1)));
      option.value = String(month);
      monthSelect.append(option);
    }
    const yearSelect = createSelect(labels.year);
    for (let year = min.getUTCFullYear(); year <= max.getUTCFullYear(); year += 1) {
      const option = element("option", "", numeral.format(year));
      option.value = String(year);
      yearSelect.append(option);
    }

    const scroll = element("div", "nz-calendar-scroll");
    const grid = element("div", "nz-calendar-grid");
    grid.setAttribute("role", "grid");
    grid.setAttribute("aria-labelledby", period.id);
    scroll.append(grid);
    container.replaceChildren(toolbar, header, jumps, scroll);

    function navigate(amount) {
      return view === "week" ? addDays(cursor, amount * 7) : addMonths(cursor, amount);
    }

    function updateSelects() {
      const year = cursor.getUTCFullYear();
      yearSelect.value = String(year);
      monthSelect.value = String(cursor.getUTCMonth() + 1);
      for (const option of monthSelect.options) {
        const month = Number(option.value);
        const first = dateFromParts(year, month, 1);
        const last = dateFromParts(year, month + 1, 0);
        option.disabled = last < min || first > max;
      }
    }

    function render(focusDay = false) {
      const days = periodDays(cursor, view);
      const caption = view === "month" ? monthYear.format(cursor)
        : `${shortDate.format(days[0])} – ${shortDate.format(days[6])}`;
      if (period.textContent !== caption) period.textContent = caption;
      updateSelects();
      const start = view === "week" ? days[0] : dateFromParts(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1);
      const end = view === "week" ? days[6] : dateFromParts(cursor.getUTCFullYear(), cursor.getUTCMonth() + 2, 0);
      previous.disabled = start <= min;
      next.disabled = end >= max;
      for (const [value, input] of modeInputs) input.checked = value === view;
      const heading = element("div", "nz-calendar-grid-row");
      heading.setAttribute("role", "row");
      for (let index = 0; index < 7; index += 1) {
        const cell = element("span", "nz-calendar-weekday", weekday.format(days[index]));
        cell.setAttribute("role", "columnheader");
        cell.setAttribute("aria-label", fullWeekday.format(days[index]));
        heading.append(cell);
      }
      const rows = [heading];
      let focusedButton;
      for (let index = 0; index < days.length; index += 7) {
        const row = element("div", "nz-calendar-grid-row");
        row.setAttribute("role", "row");
        for (const date of days.slice(index, index + 7)) {
          const iso = toISO(date);
          const isSelected = selected !== null && iso === toISO(selected);
          const cell = element("div", "nz-calendar-cell");
          cell.setAttribute("role", "gridcell");
          cell.setAttribute("aria-selected", String(isSelected));
          const day = button("nz-button nz-button-ghost nz-calendar-day nz-control-sm", numeral.format(date.getUTCDate()), fullDate.format(date));
          day.dataset.date = iso;
          day.disabled = date < min || date > max;
          day.tabIndex = iso === toISO(cursor) ? 0 : -1;
          if (iso === toISO(today)) day.setAttribute("aria-current", "date");
          if (view === "month" && date.getUTCMonth() !== cursor.getUTCMonth()) day.classList.add("nz-calendar-day-outside");
          if (isSelected) day.classList.add("nz-calendar-day-selected");
          if (day.tabIndex === 0) focusedButton = day;
          cell.append(day);
          row.append(cell);
        }
        rows.push(row);
      }
      grid.replaceChildren(...rows);
      if (focusDay && focusedButton) focusedButton.focus();
    }

    function browse(date, focusDay = false) {
      cursor = clampDate(date, min, max);
      render(focusDay);
    }

    function selectDate(date, focusDay = false) {
      if (date < min || date > max) return;
      const changed = !selected || toISO(selected) !== toISO(date);
      selected = date;
      browse(date, focusDay);
      if (changed) {
        container.dispatchEvent(new CustomEvent("nz-calendar-change", {
          bubbles: true, detail: { value: toISO(selected) }
        }));
      }
    }

    function setMode(value) {
      if (!["week", "month"].includes(value)) throw new RangeError("Calendar mode must be week or month.");
      view = value;
      render(grid.contains(doc.activeElement));
    }

    on(previous, "click", () => browse(navigate(-1)));
    on(next, "click", () => browse(navigate(1)));
    on(todayButton, "click", () => selectDate(today));
    on(monthSelect, "change", () => browse(moveToMonth(cursor, Number(yearSelect.value), Number(monthSelect.value))));
    on(yearSelect, "change", () => browse(moveToMonth(cursor, Number(yearSelect.value), Number(monthSelect.value))));
    on(grid, "click", (event) => {
      const day = event.target.closest("button[data-date]");
      if (day && !day.disabled) selectDate(parseDate(day.dataset.date), true);
    });
    on(grid, "keydown", (event) => {
      const day = event.target.closest("button[data-date]");
      if (!day || day.disabled) return;
      const date = parseDate(day.dataset.date);
      const moves = {
        ArrowLeft: () => addDays(date, -1), ArrowRight: () => addDays(date, 1),
        ArrowUp: () => addDays(date, -7), ArrowDown: () => addDays(date, 7),
        Home: () => weekStart(date), End: () => addDays(weekStart(date), 6),
        PageUp: () => addMonths(date, event.shiftKey ? -12 : -1),
        PageDown: () => addMonths(date, event.shiftKey ? 12 : 1)
      };
      if (!Object.hasOwn(moves, event.key)) return;
      event.preventDefault();
      browse(moves[event.key](), true);
    });

    const api = {
      getValue: () => selected ? toISO(selected) : null,
      getMode: () => view,
      setValue(value) {
        const focusDay = grid.contains(doc.activeElement);
        if (value === null) { selected = null; render(focusDay); return; }
        const date = parseDate(value);
        if (date < min || date > max) throw new RangeError("Calendar value is out of range.");
        selected = date;
        browse(date, focusDay);
      },
      setMode,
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

  const api = { initializeCalendar, parseDate, toISO, addDays, weekStart, addMonths, periodDays, moveToMonth };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.nicolabzCalendar = api;
})(globalThis);
