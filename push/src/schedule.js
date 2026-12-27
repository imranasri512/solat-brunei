// When to send what. All times in data/ are Brunei time (GMT+8, no daylight saving).

export const PRAYERS = ["Imsak", "Subuh", "Syuruk", "Dhuha", "Zohor", "Asar", "Maghrib", "Isyak"];
export const LEADS = [0, 5, 10, 15, 30]; // same choices as the site's menu
export const EXTRAS = [0, 1, 3]; // minutes added for the daerah: none, Tutong, Belait

const MINUTE = 60_000;
const BRUNEI = 8 * 60 * MINUTE;

const dateKey = ms => new Date(ms + BRUNEI).toISOString().slice(0, 10);

function instant(key, time) {
  const [y, mo, d] = key.split("-").map(Number);
  const [h, m] = time.split(":").map(Number);
  return Date.UTC(y, mo - 1, d, h, m) - BRUNEI;
}

// Every { at, lead, extra, prayer, time, date } for the Brunei day that contains `ms`, and the day after
function eventsAround(days, ms) {
  const events = [];
  for (const key of [dateKey(ms), dateKey(ms + 24 * 60 * MINUTE)]) {
    const day = days[key];
    if (!day) continue;
    for (const prayer of PRAYERS) {
      if (!day[prayer]) continue;
      const printed = instant(key, day[prayer]);
      for (const extra of EXTRAS) {
        const at = printed + extra * MINUTE;
        const time = new Date(at + BRUNEI).toISOString().slice(11, 16).replace(/^0/, "");
        for (const lead of LEADS) events.push({ at: at - lead * MINUTE, lead, extra, prayer, time, date: key });
      }
    }
  }
  return events.sort((a, b) => a.at - b.at);
}

// The first moment after `ms` with something to send, and everything due at that moment
export function nextEvents(days, ms) {
  const upcoming = eventsAround(days, ms).filter(event => event.at > ms);
  if (!upcoming.length) return null;
  return { at: upcoming[0].at, events: upcoming.filter(event => event.at === upcoming[0].at) };
}

export function message({ prayer, time, lead, date }) {
  return {
    title: lead ? `${prayer} dalam ${lead} minit` : `Masuk waktu ${prayer}`,
    body: `${lead ? `Waktu ${prayer}: ` : ""}${time} · Brunei Darussalam`,
    tag: `${date}-${prayer}`
  };
}
