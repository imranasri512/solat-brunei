/* =========================
   Light and dark

   "auto" (the default) is light from Syuruk to Maghrib and dark otherwise.
   Visitors can also keep it light or dark. This file runs before the page is
   painted, so there is no flash of the wrong theme; js/sky.js takes over with
   the exact prayer times once they load.
========================= */

const THEME_KEY = "theme";

let _themeChoice = (() => {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "day" || saved === "night" ? saved : "auto";
  } catch {
    return "auto";
  }
})();

let _autoTheme = (() => {
  const hour = bruneiNow().getHours();
  return hour >= 6 && hour < 18 ? "day" : "night";
})();

function themeChoice() {
  return _themeChoice;
}

function _applyTheme() {
  document.documentElement.dataset.theme = _themeChoice === "auto" ? _autoTheme : _themeChoice;
}

// What the time of day calls for (js/sky.js)
function setAutoTheme(theme) {
  _autoTheme = theme;
  _applyTheme();
  _showThemeChoice();
}

function setThemeChoice(choice) {
  _themeChoice = choice;
  try {
    if (choice === "auto") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    // storage blocked: the choice lasts until the page is closed
  }
  _applyTheme();
  _showThemeChoice();
  window.dispatchEvent(new Event("themechange"));
}

function _showThemeChoice() {
  document.querySelectorAll('input[name="theme"]').forEach(input => { input.checked = input.value === _themeChoice; });
  const button = document.getElementById("themeBtn");
  if (button) {
    button.setAttribute("aria-label", document.documentElement.dataset.theme === "night" ? "Tukar ke paparan cerah" : "Tukar ke paparan gelap");
  }
}

_applyTheme();

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll('input[name="theme"]').forEach(input => {
    input.addEventListener("change", () => setThemeChoice(input.value));
  });

  const button = document.getElementById("themeBtn");
  if (button) {
    button.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "night" ? "day" : "night";
      // Back to what the time of day gives anyway: follow the time again
      setThemeChoice(next === _autoTheme ? "auto" : next);
    });
  }
  _showThemeChoice();
});
