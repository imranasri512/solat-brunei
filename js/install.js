/* =========================
   "Tambah ke skrin utama" on phones

   A small bar on the home page, only in a phone browser and never once the
   site is opened from the home screen. Closing it hides it for 30 days. The
   footer button stays, for anyone who changes their mind.

   Android Chrome can install directly. iPhone has no way to do that from a
   page, so it gets the steps instead.
========================= */

const INSTALL_KEY = "installHiddenUntil";
const INSTALL_HIDE_DAYS = 30;

const INSTALL_STEPS = {
  ios: [
    "Tekan butang <b>Share</b> <svg viewBox='0 0 24 24' aria-hidden='true'><path d='M12 14.5V3.5M8 7l4-3.8L16 7M8 10.5H5.5V20h13v-9.5H16' /></svg>. Jika tiada, tekan <b>•••</b> dahulu.",
    "Tatal ke bawah dan pilih <b>Add to Home Screen</b>.",
    "Tekan <b>Add</b>."
  ],
  android: [
    "Tekan menu pelayar, <b>⋮</b> atau <b>≡</b>.",
    "Pilih <b>Add to Home screen</b> atau <b>Install app</b>.",
    "Tekan <b>Install</b> atau <b>Add</b>."
  ],
  inapp: [
    "Tekan menu <b>•••</b> atau <b>⋮</b> di aplikasi ini.",
    "Pilih buka di pelayar, contohnya <b>Open in browser</b>.",
    "Di pelayar, tekan <b>Tambah ke skrin utama</b> di bahagian bawah laman ini."
  ]
};

// "ios", "android", "inapp" (opened inside Instagram and the like), or null when not a phone
function installKind(ua = navigator.userAgent) {
  const ios = /iPhone|iPod/.test(ua);
  const android = /Android.*Mobile/.test(ua);
  if (!ios && !android) return null;
  const inApp = /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|Bytedance|Snapchat|Twitter|Line\//i.test(ua)
    || (android && /; wv\)/.test(ua))
    || (ios && !/Safari\//.test(ua));
  if (inApp) return "inapp";
  return ios ? "ios" : "android";
}

function initInstall() {
  const bar = document.getElementById("installBar");
  const sheet = document.getElementById("installSheet");
  const footerBtn = document.getElementById("installFooterBtn");
  const kind = installKind();
  const installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (!bar || !sheet || !kind || installed) return;

  let installEvent = null; // Android's own install window, when the browser offers it

  function hiddenUntil() {
    try {
      return Number(localStorage.getItem(INSTALL_KEY)) || 0;
    } catch {
      return 0;
    }
  }

  function hideBar(days = INSTALL_HIDE_DAYS) {
    bar.hidden = true;
    try {
      localStorage.setItem(INSTALL_KEY, String(Date.now() + days * 86400000));
    } catch {
      // storage blocked: the bar simply comes back next visit
    }
  }

  async function add() {
    if (installEvent) {
      const event = installEvent;
      installEvent = null; // it can only be used once
      event.prompt();
      await event.userChoice;
      hideBar();
      return;
    }
    if (typeof sheet.showModal === "function") sheet.showModal();
    else sheet.setAttribute("open", "");
    hideBar();
  }

  document.getElementById("installSteps").innerHTML = INSTALL_STEPS[kind].map(step => `<li><span>${step}</span></li>`).join("");

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installEvent = event;
  });
  window.addEventListener("appinstalled", () => {
    hideBar(3650);
    footerBtn.hidden = true;
  });

  document.getElementById("installBtn").addEventListener("click", add);
  document.getElementById("installClose").addEventListener("click", () => hideBar());
  footerBtn.addEventListener("click", add);
  footerBtn.hidden = false;

  document.getElementById("installDone").addEventListener("click", () => {
    if (typeof sheet.close === "function") sheet.close();
    else sheet.removeAttribute("open");
  });
  sheet.addEventListener("click", event => {
    if (event.target === sheet) sheet.close(); // tapped outside
  });

  // Let people read the prayer times first
  if (Date.now() > hiddenUntil()) setTimeout(() => { bar.hidden = false; }, 3000);
}

initInstall();
