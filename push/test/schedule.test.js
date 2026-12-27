import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { message, nextEvents } from "../src/schedule.js";

const month = ym => JSON.parse(readFileSync(new URL(`../../data/${ym}.json`, import.meta.url)));
const days = { ...month("2026-12"), ...month("2027-01") };
const at = iso => Date.parse(iso);
const brunei = ms => new Date(ms + 8 * 3600_000).toISOString().slice(0, 16);

test("Asar on 27 Dec 2026 goes out at 15:44 Brunei time", () => {
  const next = nextEvents(days, at("2026-12-27T15:43:00+08:00"));
  assert.equal(brunei(next.at), "2026-12-27T15:44");
  assert.deepEqual(next.events.map(e => [e.prayer, e.lead, e.extra]), [["Asar", 0, 0]]);
  assert.equal(message(next.events[0]).title, "Masuk waktu Asar");
});

test("early reminders come first, and midnight and New Year are crossed", () => {
  const next = nextEvents(days, at("2026-12-31T22:00:00+08:00"));
  assert.equal(brunei(next.at), "2027-01-01T04:25"); // Imsak 4:55, 30 minutes before
  assert.equal(message(next.events[0]).title, "Imsak dalam 30 minit");
});

test("a full day has 8 prayers x 5 lead times x 3 daerah, none missed or repeated", () => {
  let now = at("2026-12-27T00:00:00+08:00");
  const seen = [];
  for (;;) {
    const next = nextEvents(days, now);
    if (brunei(next.at) >= "2026-12-28T00:00") break;
    seen.push(...next.events.map(e => `${e.prayer}${e.lead}+${e.extra}`));
    now = next.at;
  }
  assert.equal(seen.length, 120);
  assert.equal(new Set(seen).size, 120);
});

test("nothing after the last month on file", () => {
  assert.equal(nextEvents(days, at("2027-02-01T00:00:00+08:00")), null);
});

test("Belait gets Asar 3 minutes later, with its own time in the message", () => {
  const next = nextEvents(days, at("2026-12-27T15:46:00+08:00"));
  assert.equal(brunei(next.at), "2026-12-27T15:47");
  assert.deepEqual(next.events.map(e => [e.prayer, e.lead, e.extra]), [["Asar", 0, 3]]);
  assert.match(message(next.events[0]).body, /^15:47/);
});
