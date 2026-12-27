/* =========================
   "Tambah ke skrin utama" on phones

   A small bar on the home page, only in a phone browser and never once the
   site is opened from the home screen. Closing it hides it for 30 days. The
   footer button stays, for anyone who changes their mind.

   Android Chrome can install directly. iPhone has no way to do that from a
   page, so it gets the steps instead.

   The same bar tells iPhone users who added the site before the icon changed
   how to get the new one, once. iPhone never updates an icon by itself. New
   installs start at /?app=2 (see manifest.webmanifest), old ones at /. After
   another icon change, raise the number here and in the manifest.
========================= */

const INSTALL_KEY = "installHiddenUntil";
const INSTALL_HIDE_DAYS = 30;

const ICON_KEY = "iconVersion";
const ICON_VERSION = "2";

const SHARE_ICON = "<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M12 14.5V3.5M8 7l4-3.8L16 7M8 10.5H5.5V20h13v-9.5H16' /></svg>";

const INSTALL_STEPS = {
  ios: [
    `Tekan butang <b>Share</b> ${SHARE_ICON}. Jika tiada, tekan <b>•••</b> dahulu.`,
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
  ],
  newIcon: [
    "Buka <b>waktusolatbn.com</b> di Safari.",
    `Tekan <b>Share</b> ${SHARE_ICON} (jika tiada, <b>•••</b> dahulu), pilih <b>Add to Home Screen</b>, kemudian <b>Add</b>.`,
    "Di skrin utama, tekan lama ikon lama (latar hitam) dan padam.",
    "Buka ikon baharu (latar biru) dan aktifkan semula notifikasi."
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

function setInstallSteps(steps) {
  document.getElementById("installSteps").innerHTML = steps.map(step => `<li><span>${step}</span></li>`).join("");
}

// Opened from the home screen: is it an iPhone that still has the old icon?
function hasOldIcon() {
  const isNew = new URLSearchParams(location.search).get("app") === ICON_VERSION;
  if (isNew) history.replaceState(null, "", location.pathname + location.hash); // keep shared links clean
  try {
    if (isNew) localStorage.setItem(ICON_KEY, ICON_VERSION);
    return /iPhone|iPod/.test(navigator.userAgent) && localStorage.getItem(ICON_KEY) !== ICON_VERSION;
  } catch {
    return false; // cannot remember the answer, so do not ask on every visit
  }
}

function initIconNotice(bar, sheet) {
  const done = () => {
    bar.hidden = true;
    try {
      localStorage.setItem(ICON_KEY, ICON_VERSION);
    } catch {
      // storage blocked
    }
  };

  document.getElementById("installText").innerHTML = "<strong>Ikon baharu</strong> Tukar ikon di skrin utama.";
  document.getElementById("installTitle").textContent = "Dapatkan ikon baharu";
  document.getElementById("installBtn").textContent = "Cara";
  setInstallSteps(INSTALL_STEPS.newIcon);

  document.getElementById("installBtn").addEventListener("click", () => sheet.showModal());
  document.getElementById("installClose").addEventListener("click", done);
  sheet.addEventListener("close", done);
  setTimeout(() => { bar.hidden = false; }, 3000);
}

function initInstallSheet(sheet) {
  document.getElementById("installDone").addEventListener("click", () => sheet.close());
  sheet.addEventListener("click", event => {
    if (event.target === sheet) sheet.close(); // tapped outside
  });
}

function initInstall() {
  const bar = document.getElementById("installBar");
  const sheet = document.getElementById("installSheet");
  const footerBtn = document.getElementById("installFooterBtn");
  const kind = installKind();
  const installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (!bar || !sheet || !kind || typeof sheet.showModal !== "function") return;
  initInstallSheet(sheet);
  if (installed) {
    if (hasOldIcon()) initIconNotice(bar, sheet);
    return;
  }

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
    sheet.showModal();
    hideBar();
  }

  setInstallSteps(INSTALL_STEPS[kind]);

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

  // Let people read the prayer times first
  if (Date.now() > hiddenUntil()) setTimeout(() => { bar.hidden = false; }, 3000);
}

initInstall();
