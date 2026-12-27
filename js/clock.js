function updateClock() {
  const now = bruneiNow();

  const clockEl = document.getElementById("clock");
  const dateEl = document.getElementById("dateText");

  if (clockEl) {
    clockEl.innerText = now.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
  }

  if (dateEl) {
    dateEl.innerText = now.toLocaleDateString("ms-MY", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }
}

updateClock();

// Someone whose phone is on another time zone sees why the two clocks differ
const clockZone = document.getElementById("clockZone");
if (clockZone) clockZone.hidden = phoneIsOnBruneiTime();

setInterval(updateClock, 1000);
