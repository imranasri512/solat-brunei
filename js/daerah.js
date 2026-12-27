/* =========================
   Daerah

   The KHEU Taqwim prints one set of times, for Brunei-Muara and Temburong, and
   says to add 1 minute in Tutong and 3 in Belait. The visitor picks a daerah,
   and every time on the site, the printout and the notifications already
   includes those minutes. The choice stays on the phone; no location is read.
========================= */

const DAERAH_KEY = "daerah";
const DAERAH = [
  { id: "brunei-muara", name: "Brunei-Muara", add: 0, kiblat: "Bandar Seri Begawan" },
  { id: "temburong", name: "Temburong", add: 0, kiblat: "Pekan Bangar" },
  { id: "tutong", name: "Tutong", add: 1, kiblat: "Pekan Tutong" },
  { id: "belait", name: "Belait", add: 3, kiblat: "Kuala Belait" }
];

let _daerah = (() => {
  try {
    return DAERAH.find(d => d.id === localStorage.getItem(DAERAH_KEY)) || DAERAH[0];
  } catch {
    return DAERAH[0];
  }
})();

function currentDaerah() {
  return _daerah;
}

const DAERAH_TIMES = ["Imsak", "Subuh", "Syuruk", "Dhuha", "Zohor", "Asar", "Maghrib", "Isyak"];

// A day from the data files, with the daerah's minutes added
function dayForDaerah(day) {
  if (!day || !_daerah.add) return day;
  const local = { ...day };
  for (const name of DAERAH_TIMES) {
    if (!day[name]) continue;
    const [h, m] = day[name].split(":").map(Number);
    const total = h * 60 + m + _daerah.add;
    local[name] = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  }
  return local;
}

// Every <select class="daerah-select"> shows the same choice
function initDaerah() {
  const selects = [...document.querySelectorAll(".daerah-select")];

  const show = () => {
    selects.forEach(select => { select.value = _daerah.id; });
    document.querySelectorAll(".daerah-name").forEach(el => { el.textContent = _daerah.name; });
  };

  selects.forEach(select => {
    DAERAH.forEach(d => select.add(new Option(d.name, d.id)));
    select.addEventListener("change", () => {
      _daerah = DAERAH.find(d => d.id === select.value) || DAERAH[0];
      try {
        localStorage.setItem(DAERAH_KEY, _daerah.id);
      } catch {
        // storage blocked: the choice lasts until the page is closed
      }
      show();
      window.dispatchEvent(new Event("daerahchange"));
    });
  });
  show();
}

initDaerah();
