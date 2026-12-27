/* =========================
   Langit hidup: the sky follows today's real prayer times

   - SKY_COLOURS holds one palette per moment of the day.
   - skyKeyframes() pins those palettes to today's times, and the colours are
     blended in between, so the sky is always moving slowly.
   - The moon is drawn with the phase of the current Hijri day.
   - The pages below use the light theme from Syuruk to Maghrib, dark otherwise.
========================= */

const SKY_COLOURS = {
  //         sky top    sky low    masjid     shade      dome       lagoon     windows    sun
  malam:   ["#060b24", "#1f2f74", "#33448f", "#212f6d", "#c4963c", "#080e2e", "#ffd27a", "#ffc46b"],
  subuh:   ["#131d55", "#8d6299", "#4a4b93", "#30326f", "#c08e42", "#131940", "#ffd27a", "#ffc46b"],
  syuruk:  ["#41579f", "#ffb088", "#f7d3c4", "#c98f8f", "#e0913a", "#3b3f7c", "#a8646e", "#ffe0ae"],
  pagi:    ["#1a69b0", "#bfe4fb", "#ffffff", "#c9dcec", "#e2a22b", "#0f5fa6", "#7ea3c4", "#ffeaa8"],
  zohor:   ["#0e69c0", "#9ad7ff", "#ffffff", "#c6dbed", "#e2a22b", "#0b569c", "#7ea3c4", "#ffdf80"],
  redup:   ["#9ca6cf", "#ffe2cc", "#fffaf4", "#ddd3dc", "#dd9a27", "#4a5a92", "#9094b6", "#ffe9a8"],
  petang:  ["#e2a883", "#ffe3bd", "#fffaf0", "#ecd0b4", "#d38a24", "#87503c", "#a9785c", "#fff0b8"],
  asar:    ["#ee9f3c", "#ffdc98", "#fff4de", "#eac28a", "#c76f18", "#944a10", "#a7682c", "#fff3cf"],
  senja:   ["#d9682f", "#ffc073", "#ffdcae", "#cf8a5e", "#b9560f", "#74301b", "#93502c", "#fff0c4"],
  maghrib: ["#56216a", "#ff7c46", "#8a3a68", "#5f2352", "#f0a23a", "#381140", "#ffd27a", "#ffc46b"]
};

const SKY_VARS = ["--sky-top", "--sky-low", "--m-body", "--m-shade", "--m-dome", "--lagoon", "--m-window", "--sun"];

// [minute of the day, palette], in order, for today's times
function skyKeyframes(times) {
  const t = name => timeToMinutes(times[name]);
  return [
    [t("Imsak") - 45, "malam"],
    [t("Subuh") + 15, "subuh"],
    [t("Syuruk") + 5, "syuruk"],
    [t("Dhuha") + 45, "pagi"],
    [t("Zohor"), "zohor"],
    [t("Asar") - 60, "zohor"],
    [t("Asar") - 36, "redup"], // blue to orange by way of lilac: straight across turns grey
    [t("Asar") - 14, "petang"],
    [t("Asar") + 15, "asar"],
    [t("Maghrib") - 30, "senja"],
    [t("Maghrib") + 5, "maghrib"],
    [t("Isyak"), "malam"]
  ];
}

const _rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const _mix = (a, b, p) => a.map((v, i) => Math.round(v + (b[i] - v) * p));
const _css = rgb => `rgb(${rgb.join(",")})`;

function _luminance(rgb) {
  const [r, g, b] = rgb.map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function _contrast(a, b) {
  const [x, y] = [_luminance(a), _luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

// The eight blended colours for a minute of the day
function skyPalette(minute, times) {
  const keys = skyKeyframes(times);
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (minute <= first[0] || minute >= last[0]) return SKY_COLOURS.malam.map(_rgb);

  const i = keys.findIndex((key, n) => minute >= key[0] && minute < keys[n + 1][0]);
  const [t0, a] = keys[i];
  const [t1, b] = keys[i + 1];
  const p = (minute - t0) / (t1 - t0);
  return SKY_COLOURS[a].map((hex, n) => _mix(_rgb(hex), _rgb(SKY_COLOURS[b][n]), p));
}

// Dark mode in the daytime: the same sky, turned most of the way down to night
function _dimmed(palette) {
  const amount = [0.95, 0.9, 0.7, 0.7, 0.3, 0.95, 0.5, 0.3];
  return palette.map((rgb, i) => _mix(rgb, _rgb(SKY_COLOURS.malam[i]), amount[i]));
}

// Light mode at night: a daytime sky with the moon in it. `night` is 0 to 1.
function _brightened(palette, night) {
  return palette.map((rgb, i) => _mix(rgb, _rgb(SKY_COLOURS.zohor[i]), 0.92 * night));
}

// White or dark text, whichever reads better on the part of the sky behind it
function skyInk(top, low) {
  const white = [255, 255, 255];
  const dark = [38, 18, 6];
  const lowest = _mix(top, low, 0.32); // where the countdown sits
  // Small text is at the top (needs 4.5), only the big countdown reaches the paler part (needs 3)
  if (_contrast(white, top) >= 4.5 && _contrast(white, lowest) >= 3) return white;
  const worst = ink => Math.min(_contrast(ink, top), _contrast(ink, lowest));
  return worst(white) >= worst(dark) ? white : dark;
}

// Moon outline for a Hijri day (1 = thin crescent, 15 = full)
function moonPath(day, r) {
  const age = Math.min(Math.max((day - 0.5) / 29.5, 0.03), 0.97);
  const waxing = age < 0.5;
  const rx = Math.abs(Math.cos(2 * Math.PI * age)) * r;
  const crescent = age < 0.25 || age > 0.75;
  const outer = waxing ? 1 : 0;
  const inner = crescent ? 1 - outer : outer;
  return `M0 ${-r}A${r} ${r} 0 0 ${outer} 0 ${r}A${rx.toFixed(2)} ${r} 0 0 ${inner} 0 ${-r}Z`;
}

function _placeInSky(el, progress) {
  if (!el) return;
  const visible = progress >= 0 && progress <= 1;
  el.classList.toggle("up", visible);
  if (!visible) return;
  el.style.left = `${(10 + progress * 80).toFixed(2)}%`;
  el.style.bottom = `${(Math.sin(Math.PI * progress) * 100).toFixed(2)}%`;
}

function _drawStars() {
  const group = document.getElementById("stars");
  if (!group || group.childElementCount) return;
  let seed = 11; // fixed seed: the same stars every night
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const star = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    star.setAttribute("cx", `${(next() * 100).toFixed(1)}%`);
    star.setAttribute("cy", `${(next() * 88).toFixed(1)}%`);
    star.setAttribute("r", (0.5 + next() ** 3 * 1.1).toFixed(2));
    star.setAttribute("opacity", (0.35 + next() * 0.65).toFixed(2));
    group.appendChild(star);
  }
}

function updateSky(times, now = bruneiNow()) {
  const hero = document.querySelector(".hero");
  if (!hero || !times || !times.Maghrib) return;
  _drawStars();

  const root = document.documentElement;
  const minute = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const syuruk = timeToMinutes(times.Syuruk);
  const maghrib = timeToMinutes(times.Maghrib);

  // How far into the night it is, 0 to 1
  const isyak = timeToMinutes(times.Isyak);
  const subuh = timeToMinutes(times.Subuh);
  const night = Math.min(Math.max(minute < 720
    ? 1 - (minute - subuh) / (syuruk - 20 - subuh)
    : (minute - maghrib - 10) / (isyak - maghrib - 10), 0), 1);

  const choice = themeChoice();
  let palette = skyPalette(minute, times);
  if (choice === "night") palette = _dimmed(palette);
  if (choice === "day") palette = _brightened(palette, night);
  palette.forEach((rgb, i) => hero.style.setProperty(SKY_VARS[i], _css(rgb)));
  root.style.setProperty("--sky-ink", skyInk(palette[0], palette[1]).join(" "));

  // Stars fade with the light
  hero.style.setProperty("--night", (choice === "day" ? 0 : night).toFixed(2));

  // Clouds and birds: in after Syuruk, out by Maghrib, faint in dark mode
  const day = Math.min(Math.max(Math.min(minute - syuruk, maghrib - minute) / 30, 0), 1);
  hero.style.setProperty("--day", (day * (choice === "night" ? 0.22 : 1)).toFixed(2));

  // Sun from Syuruk to Maghrib, moon for the rest
  _placeInSky(document.getElementById("sun"), (minute - syuruk) / (maghrib - syuruk));
  const sinceMaghrib = minute >= maghrib ? minute - maghrib : minute + 1440 - maghrib;
  _placeInSky(document.getElementById("moon"), sinceMaghrib / (1440 - maghrib + syuruk));

  // A Hijri day starts at Maghrib, so after Maghrib the moon belongs to tomorrow's date
  const moonDate = minute >= maghrib ? addDays(now, 1) : now;
  const hijri = splitHijri(formatLocalDateKey(moonDate)) || splitHijri(formatLocalDateKey(now));
  const lit = document.getElementById("moonLit");
  if (lit && hijri) lit.setAttribute("d", moonPath(Number(hijri.day), 30));

  // SOAS on most days, Jame' 'Asr on Jumaat
  hero.classList.toggle("jumaat", now.getDay() === 5);

  setAutoTheme(minute >= syuruk && minute < maghrib ? "day" : "night");
  _skyTop = _css(palette[0]);
  colourBrowserBar();
}

// The phone's status bar matches the sky on the home page and the page background elsewhere
let _skyTop = "";

function colourBrowserBar() {
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta || !_skyTop) return;
  const colour = root.dataset.page === "utama" ? _skyTop : getComputedStyle(root).getPropertyValue("--bg").trim();
  meta.setAttribute("content", colour);
}

window.addEventListener("pagechange", colourBrowserBar);
window.addEventListener("themechange", () => {
  if (typeof todayData !== "undefined" && todayData) updateSky(todayData);
});
