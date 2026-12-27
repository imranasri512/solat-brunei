/* =========================
   Upcoming Islamic events

   - Dates that fall inside js/hijri-data.js come straight from that data.
   - Dates after the end of that data are ESTIMATES: they use the browser's
     Umm al-Qura calendar, shifted so it lines up with the Brunei dates in
     hijri-data.js. They are labelled "Anggaran" on the page.
   - Ramadan, Syawal and Zulhijah are always subject to the official
     moon-sighting announcement in Brunei.
========================= */

const HIJRI_MONTHS = [
  "Muharam", "Safar", "Rabiulawal", "Rabiulakhir", "Jamadilawwal", "Jamadilakhir",
  "Rejab", "Syaaban", "Ramadan", "Syawal", "Zulkaedah", "Zulhijah"
];

// fast: "sunat" or "haram", from the two fasting lists in the KHEU Taqwim.
// days: how long it lasts. from: begins on this date and can be done any time in it.
const ISLAMIC_EVENTS = [
  { month: 1,  day: 1,  name: "Awal Muharam",         note: "Tahun Baru Hijrah" },
  { month: 1,  day: 9,  name: "Puasa Sunat Tasu’a",   note: "", fast: "sunat" },
  { month: 1,  day: 10, name: "Puasa Sunat Asyura",   note: "", fast: "sunat" },
  { month: 3,  day: 12, name: "Maulidur Rasul",       note: "Keputeraan Nabi Muhammad ﷺ" },
  { month: 7,  day: 27, name: "Israk dan Mikraj",     note: "" },
  { month: 8,  day: 15, name: "Nisfu Syaaban",        note: "" },
  { month: 9,  day: 1,  name: "Awal Ramadan",         note: "Permulaan puasa" },
  { month: 9,  day: 17, name: "Nuzul Quran",          note: "" },
  { month: 10, day: 1,  name: "Hari Raya Aidilfitri", note: "", fast: "haram" },
  { month: 10, day: 2,  name: "Puasa Sunat Enam",     note: "Berturut-turut (afdal), selang-seli atau berasingan", fast: "sunat", days: 28, from: true },
  { month: 12, day: 9,  name: "Puasa Sunat Arafah",   note: "", fast: "sunat" },
  { month: 12, day: 10, name: "Hari Raya Aidiladha",  note: "", fast: "haram" },
  { month: 12, day: 11, name: "Hari Tasyriq",         note: "", fast: "haram", days: 3 }
];

const _umalquraFormat = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC"
});

// "2026-10-06" -> Date at 12:00 UTC (avoids timezone / daylight-saving edge cases)
function _dateFromKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

function _keyFromDate(date) {
  return date.toISOString().slice(0, 10);
}

function _addDaysUTC(date, days) {
  return new Date(date.getTime() + days * 86400000);
}

function _umalquraParts(date) {
  const p = Object.fromEntries(_umalquraFormat.formatToParts(date).map(x => [x.type, x.value]));
  return { day: Number(p.day), month: Number(p.month), year: Number(p.year) };
}

// "24 Rabiulakhir 1448H" -> { day: 24, month: 4, year: 1448 }
function _parseHijri(text) {
  const match = /^(\d+)\s+(\S+)\s+(\d+)H$/.exec(text);
  if (!match) return null;
  const month = HIJRI_MONTHS.indexOf(match[2]) + 1;
  if (!month) return null;
  return { day: Number(match[1]), month, year: Number(match[3]) };
}

function _formatHijri(h) {
  return `${h.day} ${HIJRI_MONTHS[h.month - 1]} ${h.year}H`;
}

function _findEvent(h) {
  return ISLAMIC_EVENTS.find(e => e.month === h.month && e.day === h.day) || null;
}

/*
  Returns the next `limit` events that end on or after `fromKey` ("YYYY-MM-DD"):
  [{ key, endKey, name, note, fast, from, hijri, sighting, estimated }]
  `fast` keeps only "sunat" or "haram" days.
  `data` defaults to the global hijriData.
*/
function getUpcomingEvents(fromKey, limit = 6, fast = null, data = (typeof hijriData !== "undefined" ? hijriData : {})) {
  const events = [];
  const add = (key, h, ev, estimated) => {
    const endKey = _keyFromDate(_addDaysUTC(_dateFromKey(key), (ev.days || 1) - 1));
    if (endKey < fromKey || (fast && ev.fast !== fast)) return;
    const hijri = ev.days && !ev.from ? _formatHijri(h).replace(/^\d+/, `${h.day}–${h.day + ev.days - 1}`) : _formatHijri(h);
    // Ramadan, Syawal and Zulhijah wait for the moon to be sighted
    events.push({ key, endKey, name: ev.name, note: ev.note, fast: ev.fast, from: ev.from, hijri, sighting: [9, 10, 12].includes(h.month), estimated });
  };
  const keys = Object.keys(data).sort();
  const lastKey = keys.length ? keys[keys.length - 1] : null;

  // 1) Exact dates from the Hijri data
  for (const key of keys) {
    const h = _parseHijri(data[key]);
    const ev = h && _findEvent(h);
    if (ev) add(key, h, ev, false);
  }

  // 2) Estimates after the data ends
  if (events.length < limit) {
    const start = lastKey && lastKey >= fromKey ? _addDaysUTC(_dateFromKey(lastKey), 1) : _dateFromKey(fromKey);

    // Work out how far Umm al-Qura is from the Brunei date on the last known day.
    let shift = 0;
    const lastHijri = lastKey ? _parseHijri(data[lastKey]) : null;
    if (lastHijri) {
      for (const k of [0, -1, 1, -2, 2]) {
        const u = _umalquraParts(_addDaysUTC(_dateFromKey(lastKey), k));
        if (u.day === lastHijri.day && u.month === lastHijri.month && u.year === lastHijri.year) {
          shift = k;
          break;
        }
      }
    }

    for (let i = 0; i < 800 && events.length < limit; i++) {
      const date = _addDaysUTC(start, i);
      const h = _umalquraParts(_addDaysUTC(date, shift));
      const ev = _findEvent(h);
      if (ev) add(_keyFromDate(date), h, ev, true);
    }
  }

  events.sort((a, b) => a.key.localeCompare(b.key));
  return events.slice(0, limit);
}

function _daysUntil(fromKey, key) {
  return Math.round((_dateFromKey(key) - _dateFromKey(fromKey)) / 86400000);
}

function _countdownText(days) {
  if (days <= 0) return "Hari ini";
  if (days === 1) return "Esok";
  if (days < 60) return `Dalam ${days} hari`;
  const months = Math.round(days / 30);
  return `Dalam ~${months} bulan`;
}

let _eventFilter = "semua";
let _eventsToday = null;

function initEventFilters() {
  const buttons = [...document.querySelectorAll("#eventFilters button")];
  buttons.forEach(button => button.addEventListener("click", () => {
    _eventFilter = button.dataset.filter;
    buttons.forEach(b => b.setAttribute("aria-pressed", String(b === button)));
    if (_eventsToday) renderEvents(_eventsToday);
  }));
}

// "Rabu, 10 Mac 2027", "18 – 20 Mei 2027" or "Mulai Khamis, 11 Mac 2027"
function _eventDateText(ev) {
  const full = (key, weekday) => _dateFromKey(key).toLocaleDateString("ms-MY", { weekday, day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  if (ev.from) return `Mulai ${full(ev.key, "long")}`;
  if (ev.endKey === ev.key) return full(ev.key, "long");
  const [a, z] = [ev.key, ev.endKey].map(_dateFromKey);
  const first = a.getUTCMonth() === z.getUTCMonth() ? a.getUTCDate() : a.toLocaleDateString("ms-MY", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${first} – ${full(ev.endKey)}`;
}

function renderEvents(todayKey) {
  const list = document.getElementById("eventsList");
  if (!list) return;

  _eventsToday = todayKey;
  const events = getUpcomingEvents(todayKey, 9, _eventFilter === "semua" ? null : _eventFilter);
  list.innerHTML = "";

  if (!events.length) {
    list.textContent = "Tiada acara akan datang untuk dipaparkan.";
    return;
  }

  events.forEach((ev, i) => {
    const date = _dateFromKey(ev.key);
    const dayNum = date.getUTCDate();
    const monthShort = date.toLocaleDateString("ms-MY", { month: "short", timeZone: "UTC" });

    const card = document.createElement("article");
    card.className = "event-card" + (i === 0 ? " next" : "");

    const badges = [
      ev.fast === "sunat" && `<span class="badge sunat">Puasa sunat</span>`,
      ev.fast === "haram" && `<span class="badge haram">Haram berpuasa</span>`,
      ev.estimated ? `<span class="badge est">Anggaran</span>` : ev.sighting && `<span class="badge">Tertakluk anak bulan</span>`
    ].filter(Boolean).join("");

    card.innerHTML = `
      <div class="event-date" aria-hidden="true">
        <span class="event-day">${dayNum}</span>
        <span class="event-month">${monthShort}</span>
      </div>
      <div class="event-body">
        <h3>${ev.name}</h3>
        <p class="event-meta">${_eventDateText(ev)}</p>
        <p class="event-meta">${ev.hijri}${ev.note ? " · " + ev.note : ""}</p>
        <div class="event-foot">
          <span class="event-countdown">${ev.from && ev.key < todayKey ? "Sehingga hujung Syawal" : _countdownText(_daysUntil(todayKey, ev.key))}</span>
          ${badges}
        </div>
      </div>
    `;
    list.appendChild(card);
  });
}
