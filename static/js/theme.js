// Apply before styles load to avoid a light flash when dark mode is preferred.
(() => {
  const storageKey = "jianfeng-homepage-theme";
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const normalize = (value) =>
    ["auto", "light", "dark"].includes(value) ? value : "auto";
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
    if (control) control.value = mode;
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
    control.value = mode;
    control.addEventListener("change", () => {
      mode = normalize(control.value);
      try {
        window.localStorage.setItem(storageKey, mode);
      } catch {
        // The selection remains active for this page even without storage.
      }
      applyTheme();
    });
  });
})();
