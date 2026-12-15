(function (global) {
  "use strict";

  const instances = new WeakMap();
  let nextId = 0;

  // A repeated initialization must not double-bind controls in re-rendered forms.
  function mount(root, setup) {
    if (instances.has(root)) return instances.get(root);
    const controller = new AbortController();
    const { signal } = controller;
    const on = (element, event, handler) => element.addEventListener(event, handler, { signal });
    let api;
    try {
      api = setup(on);
    } catch (error) {
      controller.abort();
      throw error;
    }
    const instance = {
      ...api,
      destroy() {
        if (signal.aborted) return;
        controller.abort();
        instances.delete(root);
        api.destroy?.();
      }
    };
    instances.set(root, instance);
    return instance;
  }

  function initializeStepper(root) {
    return mount(root, (on) => {
      const field = root.querySelector('input[type="number"]');
      const less = root.querySelector("[data-decrement]");
      const more = root.querySelector("[data-increment]");
      if (!field || !less || !more) throw new Error("Stepper requires a number field and both buttons.");

      function refresh() {
        const locked = field.matches(":disabled") || field.readOnly;
        less.disabled = locked || (field.min !== "" && field.valueAsNumber <= Number(field.min));
        more.disabled = locked || (field.max !== "" && field.valueAsNumber >= Number(field.max));
      }

      function step(direction) {
        if (field.matches(":disabled") || field.readOnly) return;
        const before = field.value;
        if (field.step === "any") {
          // A manual entry may be finer than the increment used by the buttons.
          const increment = Number(field.dataset.step ?? 1);
          if (!Number.isFinite(increment) || increment <= 0) throw new RangeError("Invalid step increment.");
          const min = field.min === "" ? -Infinity : Number(field.min);
          const max = field.max === "" ? Infinity : Number(field.max);
          const next = Number((Number(field.value) + direction * increment).toPrecision(15));
          field.value = Math.max(min, Math.min(max, next));
        } else if (direction > 0) {
          field.stepUp();
        } else {
          field.stepDown();
        }
        refresh();
        if (before === field.value) return;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
      }

      on(less, "click", () => step(-1));
      on(more, "click", () => step(1));
      on(field, "input", refresh);
      if (field.form) on(field.form, "reset", () => queueMicrotask(refresh));
      refresh();
      return { refresh };
    });
  }

  function normalize(value) {
    return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  }

  function indexOptions(items) {
    const ids = new Set();
    return items.map(({ id, label }) => {
      if (typeof id !== "string" || !id.trim() || ids.has(id) || typeof label !== "string" || !label.trim()) {
        throw new TypeError("Options require unique non-empty string IDs and labels.");
      }
      ids.add(id);
      return { id, label, key: normalize(label) };
    });
  }

  function matches(items, query, limit) {
    const key = normalize(query);
    const words = key.split(/\s+/);
    const prefix = [];
    const other = [];
    for (const item of items) {
      if (item.key.startsWith(key)) prefix.push(item);
      else if (other.length < limit && words.every((word) => item.key.includes(word))) other.push(item);
      if (prefix.length === limit) break;
    }
    return prefix.concat(other).slice(0, limit);
  }

  function initializeCombobox(root, options = {}) {
    return mount(root, (on) => {
      const input = root.querySelector('[role="combobox"]');
      const value = root.querySelector('input[type="hidden"]');
      const list = root.querySelector('[role="listbox"]');
      const status = root.querySelector('[role="status"]');
      if (!input || !value || !list || !status) throw new Error("Incomplete combobox markup.");
      const { limit = 50, empty = "No results", loading = "Loading…", invalid = "Choose a listed option." } = options;
      if (!Number.isInteger(limit) || limit < 1) throw new RangeError("Invalid result limit.");
      let items = indexOptions(options.items ?? []);
      let busy = false;
      let active = -1;
      let results = [];
      if (!list.id) {
        let id;
        do { id = "nz-options-" + (++nextId); } while (document.getElementById(id));
        list.id = id;
      }
      input.setAttribute("aria-controls", list.id);
      input.setAttribute("aria-autocomplete", "list");

      function close() {
        list.hidden = true;
        active = -1;
        input.setAttribute("aria-expanded", "false");
        input.removeAttribute("aria-activedescendant");
        status.textContent = "";
      }

      function highlight(index) {
        if (active >= 0) list.children[active].setAttribute("aria-selected", "false");
        active = index;
        const option = list.children[index];
        option.setAttribute("aria-selected", "true");
        input.setAttribute("aria-activedescendant", option.id);
        option.scrollIntoView({ block: "nearest" });
      }

      function render() {
        close();
        results = busy ? [] : matches(items, value.value ? "" : input.value, limit);
        list.replaceChildren();
        if (!results.length) {
          status.textContent = busy ? loading : empty;
          return;
        }
        results.forEach((item, index) => {
          const option = document.createElement("li");
          option.id = list.id + "-" + index;
          option.setAttribute("role", "option");
          option.setAttribute("aria-selected", "false");
          option.textContent = item.label;
          list.append(option);
        });
        list.hidden = false;
        input.setAttribute("aria-expanded", "true");
        const selected = results.findIndex((item) => item.id === value.value);
        if (selected !== -1) highlight(selected);
      }

      function select(item, notify = true) {
        const previous = value.value;
        value.value = item?.id ?? "";
        input.value = item?.label ?? "";
        input.setCustomValidity("");
        close();
        if (notify && previous !== value.value) value.dispatchEvent(new Event("change", { bubbles: true }));
      }

      function restore() {
        select(items.find((item) => item.id === value.value), false);
      }

      on(input, "focus", render);
      on(input, "click", () => { if (list.hidden) render(); });
      on(input, "blur", close);
      on(input, "input", () => {
        const hadSelection = Boolean(value.value);
        value.value = "";
        input.setCustomValidity(input.value ? invalid : "");
        if (hadSelection) value.dispatchEvent(new Event("change", { bubbles: true }));
        render();
      });
      on(input, "keydown", (event) => {
        if (event.isComposing) return;
        if (event.key === "Escape" && (!list.hidden || status.textContent)) {
          event.preventDefault();
          event.stopPropagation();
          close();
        } else if (event.key === "Enter" && active >= 0) {
          event.preventDefault();
          select(results[active]);
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (list.hidden) render();
          if (!results.length) return;
          const down = event.key === "ArrowDown";
          const next = active < 0 ? (down ? 0 : results.length - 1) : active + (down ? 1 : -1);
          highlight((next + results.length) % results.length);
        }
      });
      on(list, "mousedown", (event) => event.preventDefault());
      on(list, "click", (event) => {
        const option = event.target.closest('[role="option"]');
        if (option) select(results[Array.from(list.children).indexOf(option)]);
      });
      const initial = value.value;
      if (input.form) on(input.form, "reset", (event) => queueMicrotask(() => {
        if (event.defaultPrevented) return;
        value.value = initial;
        restore();
      }));
      restore();
      return {
        clear: () => select(null),
        setItems(next) {
          items = indexOptions(next);
          if (value.value) select(items.find((item) => item.id === value.value));
          if (document.activeElement === input) render();
        },
        setLoading(state) {
          busy = Boolean(state);
          input.setAttribute("aria-busy", String(busy));
          if (document.activeElement === input) render();
        },
        destroy() {
          close();
          input.setCustomValidity("");
          input.removeAttribute("aria-busy");
        }
      };
    });
  }

  function initializeDropzone(button, { type = "Files", onDrop, onActivate, onInvalid } = {}) {
    return mount(button, (on) => {
      if (button.type !== "button" || typeof onDrop !== "function" || typeof onActivate !== "function") {
        throw new TypeError("Dropzone requires a button, onDrop and onActivate.");
      }
      const clear = () => delete button.dataset.drag;
      const accepts = (transfer) => Array.from(transfer.types).includes(type);
      function over(event) {
        event.preventDefault();
        if (button.matches(":disabled")) {
          event.dataTransfer.dropEffect = "none";
          clear();
          return;
        }
        const valid = accepts(event.dataTransfer);
        button.dataset.drag = valid ? "over" : "invalid";
        event.dataTransfer.dropEffect = valid ? "copy" : "none";
      }
      on(document, "dragstart", (event) => {
        if (!button.matches(":disabled") && accepts(event.dataTransfer)) button.dataset.drag = "ready";
      });
      on(button, "dragenter", over);
      on(button, "dragover", over);
      on(button, "dragleave", (event) => {
        if (!button.contains(event.relatedTarget)) clear();
      });
      on(button, "drop", (event) => {
        event.preventDefault();
        clear();
        if (button.matches(":disabled")) return;
        if (!accepts(event.dataTransfer)) {
          onInvalid?.();
          return;
        }
        onDrop(event.dataTransfer);
      });
      on(button, "click", onActivate);
      on(document, "dragend", clear);
      return { destroy: clear };
    });
  }

  function initializeImagePicker(root, options = {}) {
    return mount(root, (on) => {
      const file = root.querySelector('input[type="file"]:not([capture])');
      const camera = root.querySelector("input[capture]");
      const capture = root.querySelector("[data-capture]");
      const preview = root.querySelector("img");
      const clear = root.querySelector("[data-clear]");
      const status = root.querySelector('[role="status"]');
      const zone = root.querySelector(".nz-dropzone");
      if (!file || !preview || !clear || !status || !zone || Boolean(camera) !== Boolean(capture)) {
        throw new Error("Incomplete image picker markup.");
      }
      const { maxBytes = Infinity, invalid = "Choose one valid image.", loading = "Loading…" } = options;
      if (typeof maxBytes !== "number" || !(maxBytes > 0)) throw new RangeError("Invalid image size limit.");
      let current = null;
      let pending = null;
      let url = null;

      function cancel() {
        if (pending) URL.revokeObjectURL(pending);
        pending = null;
        root.removeAttribute("aria-busy");
      }

      function update(image, source, notify = true) {
        cancel();
        if (url) URL.revokeObjectURL(url);
        current = image;
        url = source;
        if (url) preview.src = url;
        else preview.removeAttribute("src");
        preview.hidden = !url;
        clear.disabled = !url;
        status.textContent = image?.name ?? "";
        if (notify) root.dispatchEvent(new CustomEvent("nz-image-change", { bubbles: true, detail: { file: image } }));
      }

      async function choose(files) {
        cancel();
        const image = files[0];
        if (files.length !== 1 || !image.type.startsWith("image/") || image.size > maxBytes) {
          status.textContent = invalid;
          return;
        }
        const source = URL.createObjectURL(image);
        pending = source;
        root.setAttribute("aria-busy", "true");
        status.textContent = loading;
        const candidate = new Image();
        candidate.src = source;
        try {
          await candidate.decode();
        } catch {
          if (source !== pending) return;
          cancel();
          status.textContent = invalid;
          return;
        }
        // A later selection, reset or teardown supersedes this decode.
        if (source !== pending) return;
        pending = null;
        update(image, source);
      }

      const dropzone = initializeDropzone(zone, {
        onActivate: () => file.click(),
        onDrop: (transfer) => choose(transfer.files),
        onInvalid: () => choose([])
      });
      for (const input of [file, camera].filter(Boolean)) {
        on(input, "change", () => {
          if (input.files.length) choose(input.files);
          input.value = "";
        });
      }
      if (camera) on(capture, "click", () => camera.click());
      on(clear, "click", () => update(null, null));
      if (file.form) on(file.form, "reset", (event) => queueMicrotask(() => {
        if (!event.defaultPrevented && (current || pending)) update(null, null);
      }));
      update(null, null, false);
      return {
        getFile: () => current,
        clear: () => update(null, null),
        destroy() {
          dropzone.destroy();
          update(null, null, false);
        }
      };
    });
  }

  const api = { initializeStepper, initializeCombobox, initializeDropzone, initializeImagePicker };
  if (typeof module !== "undefined" && module.exports) module.exports = { ...api, indexOptions, matches };
  else global.nicolabzControls = api;
})(globalThis);
