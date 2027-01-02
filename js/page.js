/* =========================
   Pages: Utama, Jadual, Kiblat, Acara

   All four live in index.html and css/style.css shows one at a time, using
   data-page on <html>. Moving between them never reloads, so the clock and the
   compass permission carry on. Each has its own address (/#kiblat), so links
   and the back button work.

   Loaded in <head> so the right page is there from the first paint.
========================= */

(function () {
  const TITLES = { utama: "", jadual: "Jadual", kiblat: "Hala Kiblat", acara: "Acara Islam" };
  const SITE = "Waktu Solat Brunei";
  const HOME = document.title; // as written in index.html, which search engines read
  const root = document.documentElement;
  const scrolled = {}; // where each page was left, for the back button

  const pageOf = hash => {
    const id = hash.replace("#", "");
    return id !== "utama" && id in TITLES ? id : "utama";
  };

  // The new page slides in from the side its tab is on. Back and forward skip
  // the animation, because the phone's own swipe already has one.
  function show(page, y, animate) {
    const order = Object.keys(TITLES);
    const from = root.dataset.page;
    if (animate) root.dataset.move = order.indexOf(page) > order.indexOf(from) ? "right" : "left";
    else delete root.dataset.move;

    scrolled[from] = window.scrollY;
    root.dataset.page = page;
    markLinks();
    window.scrollTo({ top: y, behavior: "instant" });
    window.dispatchEvent(new Event("pagechange"));
  }

  function markLinks() {
    const page = root.dataset.page;
    document.title = TITLES[page] ? `${TITLES[page]} | ${SITE}` : HOME;
    document.querySelectorAll(".dock a, .top-nav a").forEach(link => {
      if (pageOf(link.hash) === page) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  root.dataset.page = pageOf(location.hash);

  document.addEventListener("DOMContentLoaded", () => {
    markLinks();

    document.addEventListener("click", event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();

      const page = pageOf(link.hash);
      if (page === root.dataset.page) {
        window.scrollTo({ top: 0 }); // tapping the current tab goes back to the top
        return;
      }
      history.pushState(null, "", link.hash);
      show(page, 0, true);

      // Screen readers continue from the new page's heading
      const heading = document.querySelector(`#${page} h2`);
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    });
  });

  // Back, forward, or an address typed by hand
  window.addEventListener("popstate", () => {
    const page = pageOf(location.hash);
    if (page !== root.dataset.page) show(page, scrolled[page] || 0, false);
  });
})();
