(function (global) {
  "use strict";

  const reducedMotion = () => Boolean(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const noop = () => {};

  function whenVisible(elements, callback, options) {
    if (!global.IntersectionObserver) {
      elements.forEach(callback);
      return noop;
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        callback(entry.target);
      }
    }, options);
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }

  function setIndex(element, index) {
    element.style.setProperty("--nz-motion-index", String(index));
  }

  /** Reveals .nz-reveal elements and the children of .nz-reveal-group once, when they enter the viewport. */
  function reveal(root = document) {
    if (reducedMotion()) return noop;
    const find = (selector) => [...(root.matches?.(selector) ? [root] : []), ...root.querySelectorAll(selector)];
    const targets = new Set(find(".nz-reveal"));
    for (const group of find(".nz-reveal-group")) {
      // Wrapping at six keeps the last items of long lists from waiting too long.
      [...group.children].forEach((child, index) => { setIndex(child, index % 6); targets.add(child); });
    }
    for (const chart of find(".nz-reveal-bars")) {
      [...chart.children].forEach((bar, index) => setIndex(bar, index));
      targets.add(chart);
    }
    const clear = (element) => element.classList.remove("nz-reveal-ready", "nz-reveal-visible");
    targets.forEach((element) => element.classList.add("nz-reveal-ready"));
    const stop = whenVisible([...targets], (element) => {
      element.classList.add("nz-reveal-visible");
      // Clearing the classes gives transitions back to the component, such as hover effects.
      const animations = element.getAnimations ? element.getAnimations({ subtree: true }) : [];
      Promise.allSettled(animations.map((animation) => animation.finished)).then(() => clear(element));
    }, { threshold: 0.12 });
    return () => { stop(); targets.forEach(clear); };
  }

  /** Splits a heading into words and staggers them by word or by rendered line. */
  function revealTitle(element, { by = "word" } = {}) {
    if (by !== "word" && by !== "line") throw new RangeError("Title reveal mode must be word or line.");
    if (reducedMotion()) return noop;
    const original = [...element.childNodes].map((node) => node.cloneNode(true));
    const words = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    for (const node of textNodes) {
      const parts = node.textContent.split(/(\s+)/).filter(Boolean).map((part) => {
        if (!part.trim()) return document.createTextNode(part);
        const word = document.createElement("span");
        word.className = "nz-title-word";
        word.textContent = part;
        words.push(word);
        return word;
      });
      node.replaceWith(...parts);
    }
    let line = -1;
    let top = null;
    words.map((word) => word.offsetTop).forEach((offset, index) => {
      if (offset !== top) { line += 1; top = offset; }
      setIndex(words[index], by === "word" ? index : line * 2);
    });
    return () => element.replaceChildren(...original);
  }

  /** Moves the glow of .nz-halo elements with the pointer, or under the finger. */
  function halo(root = document) {
    const controller = new AbortController();
    const elements = [...(root.matches?.(".nz-halo") ? [root] : []), ...root.querySelectorAll(".nz-halo")];
    function follow(event) {
      const element = event.currentTarget;
      const box = element.getBoundingClientRect();
      element.style.setProperty("--nz-halo-x", `${event.clientX - box.left}px`);
      element.style.setProperty("--nz-halo-y", `${event.clientY - box.top}px`);
      element.dataset.halo = "on";
    }
    const leave = (event) => { delete event.currentTarget.dataset.halo; };
    for (const element of elements) {
      for (const type of ["pointerenter", "pointermove", "pointerdown"]) element.addEventListener(type, follow, { signal: controller.signal, passive: true });
      for (const type of ["pointerleave", "pointercancel"]) element.addEventListener(type, leave, { signal: controller.signal });
    }
    return () => { controller.abort(); elements.forEach((element) => { delete element.dataset.halo; }); };
  }

  /** Shows the frame matching the step crossing the middle of the viewport. */
  function pinned(section) {
    const visual = section.querySelector(".nz-pinned-visual");
    const stepList = section.querySelector(".nz-pinned-steps");
    if (!visual || !stepList) throw new TypeError("Pinned section requires a visual and steps.");
    const frames = [...visual.querySelectorAll(".nz-pinned-frame")];
    const steps = [...stepList.querySelectorAll(".nz-pinned-step")];
    if (!steps.length || frames.length !== steps.length) throw new TypeError("Pinned section requires one frame per step.");
    let active = -1;
    function activate(index) {
      if (index === active) return;
      active = index;
      [frames, steps].forEach((items) => items.forEach((item, position) => item.toggleAttribute("data-active", position === index)));
      section.dispatchEvent(new CustomEvent("nz-step-change", { bubbles: true, detail: { index } }));
    }
    activate(0);
    visual.dataset.ready = "";
    stepList.dataset.ready = "";
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) activate(steps.indexOf(entry.target));
    }, { rootMargin: "-50% 0px -50% 0px" });
    steps.forEach((step) => observer.observe(step));
    return () => {
      observer.disconnect();
      delete visual.dataset.ready;
      delete stepList.dataset.ready;
      [...frames, ...steps].forEach((item) => item.removeAttribute("data-active"));
    };
  }

  /** Applies a DOM update, morphing elements that share a view-transition-name when supported. */
  async function transition(update) {
    if (reducedMotion() || !document.startViewTransition) {
      await update();
      return;
    }
    const view = document.startViewTransition(update);
    // A skipped animation still applies the update; only update errors must surface.
    view.ready.catch(noop);
    await view.finished;
  }

  /** Counts up to a number when visible. The markup should already contain the final value. */
  function countUp(element, { to = Number(element.dataset.value), from = 0, duration = 900, locale = document.documentElement.lang || "en", format = {} } = {}) {
    if (!Number.isFinite(to) || !Number.isFinite(from)) throw new TypeError("countUp requires finite numbers.");
    // Intermediate values use the precision of the target to avoid flickering decimals.
    const digits = (String(to).split(".")[1] || "").length;
    const formatter = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, ...format });
    const show = (value) => { element.textContent = formatter.format(value); };
    if (reducedMotion()) { show(to); return noop; }
    let frame = 0;
    const stop = whenVisible([element], () => {
      let start;
      const tick = (now) => {
        start ??= now;
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - (1 - progress) ** 3;
        show(progress === 1 ? to : from + (to - from) * eased);
        if (progress < 1) frame = global.requestAnimationFrame(tick);
      };
      frame = global.requestAnimationFrame(tick);
    });
    return () => { stop(); global.cancelAnimationFrame(frame); show(to); };
  }

  /** Plays a one-shot class such as nz-shake or nz-pop, even when it was just played. */
  function play(element, className) {
    element.classList.remove(className);
    if (reducedMotion()) return;
    void element.offsetWidth;
    element.classList.add(className);
    element.addEventListener("animationend", () => element.classList.remove(className), { once: true });
  }

  global.nicolabzMotion = { reducedMotion, reveal, revealTitle, halo, pinned, transition, countUp, play };
})(typeof window === "undefined" ? globalThis : window);
