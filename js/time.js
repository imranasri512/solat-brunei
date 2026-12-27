/* =========================
   Brunei time (GMT+8), whatever time zone the phone is set to

   Always use bruneiNow() instead of new Date() for "now". It returns a Date
   whose getHours(), getDate(), getDay() and so on read as Brunei time. Compare
   it only with dates built the same way, not with real timestamps.
========================= */

const BRUNEI_OFFSET_MINUTES = 8 * 60; // no daylight saving in Brunei

function bruneiNow() {
  const t = new Date(Date.now() + BRUNEI_OFFSET_MINUTES * 60000);
  return new Date(
    t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(),
    t.getUTCHours(), t.getUTCMinutes(), t.getUTCSeconds(), t.getUTCMilliseconds()
  );
}

function phoneIsOnBruneiTime() {
  return -new Date().getTimezoneOffset() === BRUNEI_OFFSET_MINUTES;
}
