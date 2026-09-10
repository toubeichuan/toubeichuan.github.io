// Apply before styles load to avoid a light flash when dark mode is preferred.
(() => {
  const storageKey = "jianfeng-homepage-theme";
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const normalize = (value) =>
    ["auto", "light", "dark"].includes(value) ? value : "auto";
  const nextMode = { auto: "light", light: "dark", dark: "auto" };
  const labels = { auto: "System", light: "Light", dark: "Dark" };
  let mode = "auto";
  let control;
  try {
    mode = normalize(window.localStorage.getItem(storageKey));
  } catch {
    // System mode still works when browser storage is unavailable.
  }

  function applyTheme() {
    const theme =
      mode === "auto" ? (systemTheme.matches ? "dark" : "light") : mode;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themeMode = mode;
    if (control) {
      const next =
        nextMode[mode] === "auto" ? "system theme" : `${nextMode[mode]} theme`;
      const label = `Theme: ${labels[mode]}. Switch to ${next}`;
      control.setAttribute("aria-label", label);
      control.title = label;
    }
  }

  applyTheme();
  systemTheme.addEventListener("change", applyTheme);
  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey && event.key !== null) return;
    mode = normalize(event.newValue);
    applyTheme();
  });
  document.addEventListener("DOMContentLoaded", () => {
    control = document.getElementById("theme-mode");
    if (!control) return;
    applyTheme();
    control.addEventListener("click", () => {
      mode = nextMode[mode];
      try {
        window.localStorage.setItem(storageKey, mode);
      } catch {
        // The selection remains active for this page even without storage.
      }
      applyTheme();
    });
  });
})();
