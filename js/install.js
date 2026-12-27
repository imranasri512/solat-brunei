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

   And it offers notifications, once, the first time the installed app opens.
========================= */

const INSTALL_KEY = "installHiddenUntil";
const INSTALL_HIDE_DAYS = 30;

const ICON_KEY = "iconVersion";
const ICON_VERSION = "2";

const NOTIF_OFFER_KEY = "notifOffered";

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

// The same bar, with another message. `key` remembers that it has been dealt with.
function showNotice({ key, value, title, text, button, onTap }) {
  const bar = document.getElementById("installBar");
  const done = () => {
    bar.hidden = true;
    try {
      localStorage.setItem(key, value);
    } catch {
      // storage blocked
    }
  };

  document.getElementById("installText").innerHTML = `<strong>${title}</strong> ${text}`;
  const tapped = document.getElementById("installBtn");
  tapped.textContent = button;
  tapped.addEventListener("click", event => {
    event.stopPropagation(); // a tap outside the notification panel closes it
    onTap();
    done();
  });
  document.getElementById("installClose").addEventListener("click", done);
  bar.setAttribute("aria-label", title);
  setTimeout(() => { bar.hidden = false; }, 3000);
}

function initIconNotice(sheet) {
  document.getElementById("installTitle").textContent = "Dapatkan ikon baharu";
  setInstallSteps(INSTALL_STEPS.newIcon);
  showNotice({
    key: ICON_KEY,
    value: ICON_VERSION,
    title: "Ikon baharu",
    text: "Tukar ikon di skrin utama.",
    button: "Cara",
    onTap: () => sheet.showModal()
  });
}

// First time in the installed app: offer notifications, unless already answered
function shouldOfferNotifications() {
  try {
    return notificationPermission() === "default" && !localStorage.getItem(NOTIF_OFFER_KEY);
  } catch {
    return false;
  }
}

function initNotificationOffer() {
  showNotice({
    key: NOTIF_OFFER_KEY,
    value: "1",
    title: "Notifikasi solat",
    text: "Walaupun app ditutup.",
    button: "Aktifkan",
    onTap: () => {
      setNotificationsEnabled(true); // asks for permission, which must follow a tap
      document.getElementById("notifBtn").click(); // and shows the choices
    }
  });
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
    if (hasOldIcon()) initIconNotice(sheet);
    else if (shouldOfferNotifications()) initNotificationOffer();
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
