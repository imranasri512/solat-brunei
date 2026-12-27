// Runs before the page is painted so there is no flash of the wrong theme.
// js/sky.js takes over with the exact Syuruk and Maghrib times once they load.
(function () {
  const hour = new Date().getHours();
  document.documentElement.dataset.theme = hour >= 6 && hour < 18 ? "day" : "night";
})();
