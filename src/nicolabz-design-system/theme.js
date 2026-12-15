(() => {
  const storageKey = "nicolabz-theme";
  const root = document.documentElement;
  const systemTheme = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  let savedTheme = null;
  let hasUserChoice = false;

  try {
    savedTheme = localStorage.getItem(storageKey);
    if (savedTheme !== null && savedTheme !== "light" && savedTheme !== "dark") {
      console.warn("Thème enregistré invalide :", savedTheme);
      savedTheme = null;
    }
  } catch (error) {
    console.warn("Impossible de lire le thème enregistré :", error);
  }
  hasUserChoice = savedTheme !== null;

  function applyTheme(theme) {
    root.dataset.theme = theme;
    window.dispatchEvent(new CustomEvent("nicolabz-theme-change", { detail: { theme } }));
  }

  function setTheme(theme) {
    if (theme !== "light" && theme !== "dark") {
      throw new TypeError("Le thème doit être « light » ou « dark ».");
    }
    hasUserChoice = true;
    applyTheme(theme);
    try {
      localStorage.setItem(storageKey, theme);
    } catch (error) {
      console.warn("Impossible d'enregistrer le thème :", error);
    }
  }

  const initializedToggles = new WeakMap();

  function initializeToggle(button) {
    if (initializedToggles.has(button)) return initializedToggles.get(button);
    const label = button.querySelector("[data-theme-label]");
    const moon = button.querySelector("[data-theme-moon]");
    const sun = button.querySelector("[data-theme-sun]");
    const lightLabel = button.dataset.themeLightLabel || "Switch to light theme";
    const darkLabel = button.dataset.themeDarkLabel || "Switch to dark theme";

    function sync() {
      const isDark = root.dataset.theme === "dark";
      const actionLabel = isDark ? lightLabel : darkLabel;
      button.setAttribute("aria-label", actionLabel);
      if (label) label.textContent = actionLabel;
      if (moon) moon.toggleAttribute("hidden", isDark);
      if (sun) sun.toggleAttribute("hidden", !isDark);
    }

    function toggle() {
      setTheme(root.dataset.theme === "dark" ? "light" : "dark");
    }

    button.addEventListener("click", toggle);
    window.addEventListener("nicolabz-theme-change", sync);
    sync();

    function dispose() {
      button.removeEventListener("click", toggle);
      window.removeEventListener("nicolabz-theme-change", sync);
      initializedToggles.delete(button);
    }

    initializedToggles.set(button, dispose);
    return dispose;
  }

  window.nicolabzTheme = {
    getTheme: () => root.dataset.theme,
    setTheme,
    initializeToggle,
    toggle: () => setTheme(root.dataset.theme === "dark" ? "light" : "dark")
  };

  applyTheme(savedTheme || (systemTheme && systemTheme.matches ? "dark" : "light"));
  if (systemTheme && systemTheme.addEventListener) {
    systemTheme.addEventListener("change", (event) => {
      if (!hasUserChoice) applyTheme(event.matches ? "dark" : "light");
    });
  }
})();
