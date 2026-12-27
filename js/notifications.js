/* =========================
   Prayer time notifications

   Two ways, in this order:
   1. Push: the sender in push/ wakes the phone at prayer time, even when the
      site is closed. Used whenever the phone and the sender are both ready.
   2. This page: checks the time itself, so it only works while the site is
      open. Used when push is not available.
========================= */

const NOTIF_STORAGE_KEY = "waktusolat.notifications.v1";
const NOTIF_FIRED_KEY = "waktusolat.notifications.fired.v1";
const NOTIF_GRACE_MS = 5 * 60 * 1000; // still fire if the tab woke up up to 5 min late
const NOTIF_PRAYER_NAMES = ["Imsak", "Subuh", "Syuruk", "Dhuha", "Zohor", "Asar", "Maghrib", "Isyak"];

const NOTIF_DEFAULTS = {
  enabled: false,
  push: false,
  lead: 0,
  prayers: {
    Imsak: false, Subuh: true, Syuruk: false, Dhuha: false,
    Zohor: true, Asar: true, Maghrib: true, Isyak: true
  }
};

let notifSettings = loadNotifSettings();

/* ---------- storage ---------- */

function loadNotifSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(NOTIF_STORAGE_KEY));
    if (saved && typeof saved === "object") {
      return {
        enabled: !!saved.enabled,
        push: !!saved.push, // the sender has this phone, so this page stays quiet
        lead: Number(saved.lead) || 0,
        prayers: { ...NOTIF_DEFAULTS.prayers, ...(saved.prayers || {}) }
      };
    }
  } catch (err) { /* storage blocked or corrupt: use defaults */ }
  return JSON.parse(JSON.stringify(NOTIF_DEFAULTS));
}

function saveNotifSettings() {
  try { localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifSettings)); } catch (err) { /* ignore */ }
}

function loadFired() {
  try { return JSON.parse(localStorage.getItem(NOTIF_FIRED_KEY)) || {}; } catch (err) { return {}; }
}

function saveFired(fired) {
  try { localStorage.setItem(NOTIF_FIRED_KEY, JSON.stringify(fired)); } catch (err) { /* ignore */ }
}

/* ---------- capability ---------- */

function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

function notificationPermission() {
  return notificationsSupported() ? Notification.permission : "unsupported";
}

async function registerNotificationWorker() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("sw.js");
  } catch (err) {
    return null;
  }
}

/* ---------- push: works with the site closed ---------- */

const PUSH_API = "/api/push/";

function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window;
}

function pushPost(action, body) {
  return fetch(PUSH_API + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

function _keyBytes(base64url) {
  const binary = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function _sameKey(subscription, key) {
  const current = subscription.options && subscription.options.applicationServerKey;
  if (!current) return true; // the browser does not say: leave it alone
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((byte, i) => byte === key[i]);
}

async function currentPushSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg && reg.pushManager ? reg.pushManager.getSubscription() : null;
}

// Tell the sender about this phone and the current choices. Runs after every
// change and on every visit, so the two never drift apart.
async function syncPush() {
  if (!pushSupported() || !notifSettings.enabled || notificationPermission() !== "granted") return;

  try {
    const response = await fetch(PUSH_API + "key");
    const isJson = (response.headers.get("Content-Type") || "").includes("json");
    if (!response.ok || !isJson) throw new Error("push sender not available");
    const key = _keyBytes((await response.json()).key);

    await registerNotificationWorker();
    const reg = await navigator.serviceWorker.ready;
    let subscription = await reg.pushManager.getSubscription();
    if (subscription && !_sameKey(subscription, key)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    }

    const saved = await pushPost("subscribe", {
      subscription: subscription.toJSON(),
      prayers: NOTIF_PRAYER_NAMES.filter(name => notifSettings.prayers[name]),
      lead: notifSettings.lead,
      extra: currentDaerah().add
    });
    if (!saved.ok) throw new Error(`push sender answered ${saved.status}`);
    notifSettings.push = true;
  } catch (err) {
    console.info("Notifications will only work while the site is open:", err.message);
    // A phone the sender already knows stays with it: this may just be a weak signal
    const known = await currentPushSubscription().catch(() => null);
    if (!known) notifSettings.push = false;
  }
  saveNotifSettings();
  syncNotificationUI();
}

let _pushTimer = 0;
function syncPushSoon() {
  clearTimeout(_pushTimer);
  _pushTimer = setTimeout(syncPush, 600); // one message for several quick taps
}

async function stopPush() {
  notifSettings.push = false;
  saveNotifSettings();
  try {
    const subscription = await currentPushSubscription();
    if (!subscription) return;
    await subscription.unsubscribe(); // this alone stops every notification
    await pushPost("unsubscribe", { endpoint: subscription.endpoint });
  } catch (err) { /* offline: the sender forgets the phone when a push bounces */ }
}

async function sendTestNotification() {
  const subscription = notifSettings.push ? await currentPushSubscription().catch(() => null) : null;
  if (subscription) {
    const sent = await pushPost("test", { endpoint: subscription.endpoint }).then(r => r.ok, () => false);
    if (sent) return;
  }
  showPrayerNotification("Waktu Solat Brunei", "Notifikasi berfungsi. Semoga bermanfaat.", "test");
}

/* ---------- showing a notification ---------- */

async function showPrayerNotification(title, body, tag) {
  if (notificationPermission() !== "granted") return false;

  const options = {
    body,
    tag,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    lang: "ms"
  };

  try {
    // Service worker route (required on Android Chrome)
    if ("serviceWorker" in navigator) {
      const reg = (await navigator.serviceWorker.getRegistration()) || (await registerNotificationWorker());
      if (reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch (err) {
    try { new Notification(title, options); return true; } catch (e) { return false; }
  }
}

function notificationText(name, time, lead) {
  if (lead > 0) {
    return { title: `${name} dalam ${lead} minit`, body: `Waktu ${name}: ${time} · Brunei Darussalam` };
  }
  return { title: `Masuk waktu ${name}`, body: `${time} · Brunei Darussalam` };
}

/* ---------- scheduler ---------- */

function _prayerDateTime(dateKey, time) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, min, 0, 0);
}

async function checkNotifications() {
  if (!notifSettings.enabled || notificationPermission() !== "granted") return;
  if (notifSettings.push) return; // the sender takes care of it

  const now = bruneiNow();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const dayKeys = [formatLocalDateKey(now), formatLocalDateKey(tomorrow)];

  const fired = loadFired();
  let changed = false;

  for (const dateKey of dayKeys) {
    const day = await getPrayerDay(dateKey);
    if (!day) continue;

    for (const name of NOTIF_PRAYER_NAMES) {
      if (!notifSettings.prayers[name] || !day[name]) continue;

      const target = _prayerDateTime(dateKey, day[name]);
      const fireAt = new Date(target.getTime() - notifSettings.lead * 60000);
      const late = now - fireAt;
      const id = `${dateKey}:${name}:${notifSettings.lead}`;

      if (late >= 0 && late <= NOTIF_GRACE_MS && !fired[id]) {
        fired[id] = now.getTime();
        changed = true;
        const text = notificationText(name, day[name], notifSettings.lead);
        showPrayerNotification(text.title, text.body, `${dateKey}-${name}`);
      }
    }
  }

  // Forget entries older than two days
  const cutoff = now.getTime() - 2 * 86400000;
  for (const id of Object.keys(fired)) {
    if (fired[id] < cutoff) { delete fired[id]; changed = true; }
  }
  if (changed) saveFired(fired);
}

/* ---------- settings panel ---------- */

function describeNotificationStatus() {
  const perm = notificationPermission();
  if (perm === "unsupported") {
    // iPhone only offers notifications once the site is on the home screen
    const kind = typeof installKind === "function" ? installKind() : null;
    if (kind === "ios") return "Di iPhone, tambah laman ini ke skrin utama dahulu, kemudian aktifkan notifikasi dari sana.";
    if (kind === "inapp") return "Buka laman ini di Safari atau Chrome untuk aktifkan notifikasi.";
    return "Pelayar ini tidak menyokong notifikasi.";
  }
  if (perm === "denied" && navigator.standalone) return "Notifikasi disekat. Benarkan di Settings > Notifications > Waktu Solat.";
  if (perm === "denied") return "Notifikasi disekat. Benarkan di tetapan pelayar untuk laman ini.";
  if (notifSettings.enabled && perm === "granted") {
    return notifSettings.push
      ? "Aktif. Notifikasi sampai walaupun laman ini ditutup."
      : "Aktif semasa laman ini dibuka sahaja.";
  }
  return "Belum aktif.";
}

function syncNotificationUI() {
  const btn = document.getElementById("notifBtn");
  const toggle = document.getElementById("notifEnabled");
  const status = document.getElementById("notifStatus");
  const lead = document.getElementById("notifLead");
  const testBtn = document.getElementById("notifTest");
  const perm = notificationPermission();
  const active = notifSettings.enabled && perm === "granted";

  if (btn) btn.classList.toggle("on", active);
  if (toggle) {
    toggle.checked = active;
    toggle.disabled = perm === "unsupported" || perm === "denied";
  }
  if (status) status.textContent = describeNotificationStatus();
  if (lead) lead.value = String(notifSettings.lead);
  if (testBtn) testBtn.disabled = perm !== "granted";

  document.querySelectorAll("#notifPrayers input[type=checkbox]").forEach(box => {
    box.checked = !!notifSettings.prayers[box.value];
    box.disabled = !active;
  });
  if (lead) lead.disabled = !active;
}

async function setNotificationsEnabled(wantEnabled) {
  if (!wantEnabled) {
    notifSettings.enabled = false;
    saveNotifSettings();
    syncNotificationUI();
    await stopPush();
    return;
  }

  if (!notificationsSupported()) { syncNotificationUI(); return; }

  let perm = Notification.permission;
  if (perm === "default") {
    try { perm = await Notification.requestPermission(); } catch (err) { perm = Notification.permission; }
  }

  if (perm === "granted") {
    await registerNotificationWorker();
    notifSettings.enabled = true;
    saveNotifSettings();
    syncNotificationUI();
    await syncPush();
    checkNotifications();
  } else {
    notifSettings.enabled = false;
    saveNotifSettings();
  }
  syncNotificationUI();
}

function initNotifications() {
  const btn = document.getElementById("notifBtn");
  const panel = document.getElementById("notifPanel");
  if (!btn || !panel) return;

  function setPanel(open) {
    panel.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) syncNotificationUI();
  }

  btn.addEventListener("click", e => {
    e.stopPropagation();
    setPanel(panel.hidden);
  });

  document.addEventListener("click", e => {
    if (!panel.hidden && !panel.contains(e.target) && e.target !== btn) setPanel(false);
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !panel.hidden) { setPanel(false); btn.focus(); }
  });

  document.getElementById("notifEnabled").addEventListener("change", e => {
    setNotificationsEnabled(e.target.checked);
  });

  document.getElementById("notifLead").addEventListener("change", e => {
    notifSettings.lead = Number(e.target.value) || 0;
    saveNotifSettings();
    syncPushSoon();
  });

  document.querySelectorAll("#notifPrayers input[type=checkbox]").forEach(box => {
    box.addEventListener("change", () => {
      notifSettings.prayers[box.value] = box.checked;
      saveNotifSettings();
      syncPushSoon();
    });
  });

  document.getElementById("notifTest").addEventListener("click", sendTestNotification);

  window.addEventListener("daerahchange", syncPushSoon);

  // If the person already allowed notifications earlier, make sure the worker is ready.
  if (notifSettings.enabled && notificationPermission() === "granted") {
    registerNotificationWorker();
    syncPush();
  } else if (notifSettings.enabled) {
    notifSettings.enabled = false; // permission was revoked in the browser
    saveNotifSettings();
  }

  syncNotificationUI();
  checkNotifications();
  setInterval(checkNotifications, 15000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkNotifications();
  });
}
