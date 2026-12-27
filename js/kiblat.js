/* =========================
   Hala kiblat

   Privacy: this file never asks for the visitor's location. The angles are the
   official ones printed in the KHEU Taqwim 2027 (source: Jabatan Ukur), and the
   visitor picks a town. The compass only reads which way the phone is facing.
   Nothing here is saved or sent anywhere. Geolocation is also switched off for
   the whole site in _headers (Permissions-Policy: geolocation=()).
========================= */

const KIBLAT_PLACES = [
  { name: "Bandar Seri Begawan", dms: [290, 48, 58] },
  { name: "Pekan Muara",         dms: [290, 45, 53] },
  { name: "Pekan Tutong",        dms: [290, 52, 8] },
  { name: "Pekan Seria",         dms: [290, 57, 15] },
  { name: "Kuala Belait",        dms: [290, 58, 35] },
  { name: "Pekan Bangar",        dms: [290, 51, 17] }
];

const KIBLAT_TOLERANCE = 3; // degrees either side that count as facing the kiblat

function _dmsToDegrees([d, m, s]) {
  return d + m / 60 + s / 3600;
}

// Shortest turn from one bearing to another: -180..180, positive = turn right
function _turn(from, to) {
  return ((to - from + 540) % 360) - 180;
}

// Bearing of the top of the screen in degrees clockwise from north, or null
function _headingFromEvent(event) {
  let heading = null;
  if (typeof event.webkitCompassHeading === "number" && event.webkitCompassHeading >= 0) {
    heading = event.webkitCompassHeading; // iPhone / iPad
  } else if (event.absolute && typeof event.alpha === "number") {
    heading = 360 - event.alpha; // Android
  }
  if (heading === null || Number.isNaN(heading)) return null;

  const screenAngle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  return (heading + screenAngle + 360) % 360;
}

function _drawKiblatTicks(group) {
  for (let deg = 0; deg < 360; deg += 10) {
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    const major = deg % 30 === 0;
    line.setAttribute("x1", "0");
    line.setAttribute("x2", "0");
    line.setAttribute("y1", "-116");
    line.setAttribute("y2", major ? "-106" : "-111");
    line.setAttribute("transform", `rotate(${deg})`);
    if (major) line.setAttribute("class", "major");
    group.appendChild(line);
  }
}

function initKiblat() {
  const section = document.getElementById("kiblat");
  if (!section) return;

  const select = document.getElementById("kiblatPlace");
  const angleText = document.getElementById("kiblatAngle");
  const dial = document.getElementById("kiblatDial");
  const pointer = document.getElementById("kiblatPointer");
  const button = document.getElementById("kiblatBtn");
  const hint = document.getElementById("kiblatHint");
  const live = document.getElementById("kiblatLive");

  let bearing = _dmsToDegrees(KIBLAT_PLACES[0].dms);
  let active = false;     // visitor switched the compass on
  let listening = false;  // sensor events currently attached
  let onScreen = true;
  let shown = 0;          // smoothed heading, not wrapped, so the dial never spins the long way
  let latest = null;      // last heading from the sensor
  let poorAccuracy = false;
  let aligned = false;
  let frame = 0;
  let noDataTimer = 0;

  _drawKiblatTicks(document.getElementById("kiblatTicks"));
  KIBLAT_PLACES.forEach((place, i) => select.add(new Option(place.name, String(i))));

  function showPlace() {
    const { dms } = KIBLAT_PLACES[Number(select.value) || 0];
    bearing = _dmsToDegrees(dms);
    angleText.textContent = `${dms[0]}° ${String(dms[1]).padStart(2, "0")}′ ${String(dms[2]).padStart(2, "0")}″`;
    pointer.setAttribute("transform", `rotate(${bearing.toFixed(2)})`);
    if (latest !== null) draw();
  }

  function setHint(text) {
    if (hint.textContent !== text) hint.textContent = text;
  }

  function setAligned(value) {
    if (aligned === value) return;
    aligned = value;
    section.classList.toggle("aligned", value);
    live.textContent = value ? "Menghadap kiblat" : ""; // read out by screen readers
  }

  function draw() {
    dial.setAttribute("transform", `rotate(${(-shown).toFixed(2)})`);
    if (latest === null) return;

    const turn = _turn(((shown % 360) + 360) % 360, bearing);
    // Never say "facing the kiblat" on a reading the phone itself does not trust
    section.classList.toggle("unsure", poorAccuracy);
    setAligned(!poorAccuracy && Math.abs(turn) <= KIBLAT_TOLERANCE);

    if (poorAccuracy) setHint("Kompas belum tepat. Gerakkan telefon membentuk angka 8.");
    else if (aligned) setHint("Menghadap kiblat");
    else setHint(`Pusing ke ${turn > 0 ? "kanan" : "kiri"} ${Math.round(Math.abs(turn))}°`);
  }

  function animate() {
    frame = 0;
    if (latest === null) return;
    const step = _turn(((shown % 360) + 360) % 360, latest);
    shown += Math.abs(step) < 0.1 ? step : step * 0.2;
    draw();
    if (Math.abs(step) >= 0.1) frame = requestAnimationFrame(animate);
  }

  function onOrientation(event) {
    const heading = _headingFromEvent(event);
    if (heading === null) return;

    clearTimeout(noDataTimer);
    if (latest === null) shown = heading; // first reading: go straight there
    latest = heading;

    const accuracy = event.webkitCompassAccuracy;
    poorAccuracy = typeof accuracy === "number" && (accuracy < 0 || accuracy > 25);

    if (!frame) frame = requestAnimationFrame(animate);
  }

  // Only read the sensor while the compass is on, visible and in the open tab
  function updateListening() {
    const want = active && onScreen && !document.hidden;
    if (want === listening) return;
    listening = want;
    const method = want ? "addEventListener" : "removeEventListener";
    if ("ondeviceorientationabsolute" in window) window[method]("deviceorientationabsolute", onOrientation);
    else window[method]("deviceorientation", onOrientation);
  }

  function stop(message) {
    active = false;
    updateListening();
    clearTimeout(noDataTimer);
    cancelAnimationFrame(frame);
    frame = 0;
    latest = null;
    shown = 0;
    poorAccuracy = false;
    setAligned(false);
    section.classList.remove("compass-on", "unsure");
    draw();
    button.textContent = "Guna kompas";
    setHint(message || defaultHint);
  }

  async function start() {
    // iPhone asks for permission, and only allows the question after a tap
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
      let answer = "denied";
      try {
        answer = await DeviceOrientationEvent.requestPermission();
      } catch (err) {
        console.warn("Compass permission failed:", err);
      }
      if (answer !== "granted") {
        stop("Kompas tidak dibenarkan. Tutup dan buka semula laman ini untuk cuba lagi, atau guna sudut di bawah.");
        return;
      }
    }

    active = true;
    section.classList.add("compass-on");
    button.textContent = "Tutup kompas";
    setHint("Pegang telefon mendatar, jauh dari besi dan magnet.");
    updateListening();
    noDataTimer = setTimeout(() => {
      if (latest === null) stop("Tiada bacaan kompas pada peranti ini. Guna sudut di bawah dengan kompas biasa.");
    }, 4000);
  }

  const hasCompass = "DeviceOrientationEvent" in window && window.matchMedia("(pointer: coarse)").matches;
  const defaultHint = hasCompass
    ? "Rajah menunjukkan utara di atas."
    : "Rajah menunjukkan utara di atas. Buka laman ini di telefon untuk guna kompas.";

  button.hidden = !hasCompass;
  button.addEventListener("click", () => (active ? stop() : start()));
  select.addEventListener("change", showPlace);
  document.addEventListener("visibilitychange", updateListening);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      updateListening();
    }).observe(section);
  }

  // Start with the town of the chosen daerah
  const useDaerah = () => {
    const i = KIBLAT_PLACES.findIndex(place => place.name === currentDaerah().kiblat);
    if (i >= 0) select.value = String(i);
    showPlace();
  };
  window.addEventListener("daerahchange", useDaerah);
  useDaerah();
  setHint(defaultHint);
}

initKiblat();
