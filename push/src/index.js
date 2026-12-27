/*
  Prayer notifications that arrive even when the site is closed.

  What is stored, per phone: the push address its browser gave us, the keys to
  encrypt for it, the chosen prayers, the lead time and the minutes to add for
  the chosen daerah (0, 1 or 3). No name, no location, no IP address.

  Phones are spread over a few Durable Objects ("shards"). Each one sleeps
  until the next prayer time, then sends in small batches, one batch per alarm,
  which keeps every run inside the free plan's limits.
*/

import { DurableObject } from "cloudflare:workers";
import { DAYS } from "./days.js";
import { EXTRAS, LEADS, PRAYERS, message, nextEvents } from "./schedule.js";
import { createVapidKeys, encrypt, fromBase64Url, isPublicKey, vapidHeader } from "./webpush.js";

const SHARD_COUNT = 8;
const BATCH = 10;
const MAX_LATE = 10 * 60_000; // a prayer alert older than this is no longer useful
const MAX_PER_SHARD = 20_000;
const CONTACT = "https://waktusolatbn.com";

// Only real browser push services, so nobody can make us call other addresses
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

function allowedEndpoint(value, env) {
  try {
    const url = new URL(value);
    if (env.TEST_PUSH_HOST && url.host === env.TEST_PUSH_HOST) return true; // local tests only
    return url.protocol === "https:" && !url.port && value.length < 1024 && PUSH_HOSTS.some(host => host.test(url.hostname));
  } catch {
    return false;
  }
}

async function readSubscription(body, env) {
  const { subscription, prayers, lead, extra = 0 } = body || {}; // pages opened before the daerah picker send no extra
  if (!allowedEndpoint(subscription?.endpoint, env)) return null;
  try {
    if (fromBase64Url(subscription.keys.auth).length !== 16) return null;
    if (!(await isPublicKey(subscription.keys.p256dh))) return null;
  } catch {
    return null;
  }
  if (!Array.isArray(prayers) || !LEADS.includes(lead) || !EXTRAS.includes(extra)) return null;
  const mask = PRAYERS.reduce((bits, name, i) => (prayers.includes(name) ? bits | (1 << i) : bits), 0);
  return { endpoint: subscription.endpoint, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth, mask, lead, extra };
}

async function shardFor(endpoint, env) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint)));
  return env.SHARDS.getByName(`shard-${hash[0] % SHARD_COUNT}`);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const action = url.pathname.replace("/api/push/", "");

    if (request.method === "GET" && action === "key") {
      return json({ key: (await env.SHARDS.getByName("shard-0").vapidKeys()).publicKey });
    }
    if (request.method !== "POST") return json({ error: "not found" }, 404);
    if (request.headers.get("Origin") !== url.origin) return json({ error: "forbidden" }, 403);

    // The address is only counted for a minute by Cloudflare, never stored by us
    const visitor = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!(await env.LIMITER.limit({ key: visitor })).success) return json({ error: "too many requests" }, 429);

    const raw = await request.text();
    if (raw.length > 4096) return json({ error: "too large" }, 413);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ error: "bad request" }, 400);
    }

    if (action === "subscribe") {
      const row = await readSubscription(body, env);
      if (!row) return json({ error: "bad request" }, 400);
      const shard = await shardFor(row.endpoint, env);
      if (!row.mask) {
        await shard.remove(row.endpoint); // no prayers chosen: nothing to keep
        return json({ ok: true });
      }
      const saved = await shard.save(row);
      return json({ ok: saved }, saved ? 200 : 503);
    }

    if (action === "unsubscribe" || action === "test") {
      if (typeof body?.endpoint !== "string" || !allowedEndpoint(body.endpoint, env)) return json({ error: "bad request" }, 400);
      const shard = await shardFor(body.endpoint, env);
      if (action === "unsubscribe") {
        await shard.remove(body.endpoint);
        return json({ ok: true });
      }
      const sent = await shard.test(body.endpoint);
      return json({ ok: sent }, sent ? 200 : 409);
    }

    return json({ error: "not found" }, 404);
  }
};

export class PushShard extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS phones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      mask INTEGER NOT NULL,
      lead INTEGER NOT NULL,
      tested INTEGER NOT NULL DEFAULT 0,
      extra INTEGER NOT NULL DEFAULT 0
    )`);
    // Phones saved before the daerah picker existed
    const columns = this.sql.exec("PRAGMA table_info(phones)").toArray().map(column => column.name);
    if (!columns.includes("extra")) this.sql.exec("ALTER TABLE phones ADD COLUMN extra INTEGER NOT NULL DEFAULT 0");
    this.sql.exec("DROP INDEX IF EXISTS phones_lead");
    this.sql.exec("CREATE INDEX IF NOT EXISTS phones_when ON phones (lead, extra, id)");
    this.tokens = new Map(); // signed VAPID headers, reused until they are nearly out of date
  }

  // Made once by shard-0, kept there, and copied by the others. Never leaves Cloudflare.
  async vapidKeys() {
    let keys = await this.ctx.storage.get("vapid");
    if (keys) return keys;
    if (this.ctx.id.equals(this.env.SHARDS.idFromName("shard-0"))) {
      keys = await this.ctx.blockConcurrencyWhile(async () => {
        const existing = await this.ctx.storage.get("vapid");
        if (existing) return existing;
        const made = await createVapidKeys();
        await this.ctx.storage.put("vapid", made);
        return made;
      });
    } else {
      keys = await this.env.SHARDS.getByName("shard-0").vapidKeys();
      await this.ctx.storage.put("vapid", keys);
    }
    return keys;
  }

  async save({ endpoint, p256dh, auth, mask, lead, extra }) {
    const known = this.sql.exec("SELECT 1 FROM phones WHERE endpoint = ?", endpoint).toArray().length > 0;
    if (!known && this.sql.exec("SELECT COUNT(*) AS n FROM phones").one().n >= MAX_PER_SHARD) return false;
    this.sql.exec(
      `INSERT INTO phones (endpoint, p256dh, auth, mask, lead, extra) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, mask = excluded.mask, lead = excluded.lead, extra = excluded.extra`,
      endpoint, p256dh, auth, mask, lead, extra
    );
    if ((await this.ctx.storage.getAlarm()) === null) await this.scheduleNext(Date.now());
    return true;
  }

  async remove(endpoint) {
    this.sql.exec("DELETE FROM phones WHERE endpoint = ?", endpoint);
  }

  async test(endpoint) {
    const phone = this.sql.exec("SELECT * FROM phones WHERE endpoint = ?", endpoint).toArray()[0];
    if (!phone || Date.now() - phone.tested < 5_000) return false;
    this.sql.exec("UPDATE phones SET tested = ? WHERE id = ?", Date.now(), phone.id);
    return this.send(phone, { title: "Waktu Solat Brunei", body: "Notifikasi berfungsi. Semoga bermanfaat.", tag: "test" });
  }

  // `job` is what to send at the next alarm, and how far down the list we are
  async scheduleNext(after) {
    const next = nextEvents(DAYS, after);
    if (!next) {
      await this.ctx.storage.delete("job"); // past the last Taqwim: starts again when someone subscribes
      return;
    }
    await this.ctx.storage.put("job", { ...next, event: 0, afterId: 0 });
    await this.ctx.storage.setAlarm(next.at);
  }

  async alarm() {
    const job = await this.ctx.storage.get("job");
    if (!job) return;

    const empty = this.sql.exec("SELECT 1 FROM phones LIMIT 1").toArray().length === 0;
    if (empty) {
      await this.ctx.storage.delete("job"); // nobody left: sleep until someone subscribes
      return;
    }

    let { event, afterId } = job;
    let phones = [];
    if (Date.now() - job.at <= MAX_LATE) {
      // Skip straight over events nobody asked for
      while (event < job.events.length && !phones.length) {
        const { prayer, lead, extra = 0 } = job.events[event];
        phones = this.sql.exec(
          "SELECT * FROM phones WHERE lead = ? AND extra = ? AND id > ? AND mask & ? ORDER BY id LIMIT ?",
          lead, extra, afterId, 1 << PRAYERS.indexOf(prayer), BATCH
        ).toArray();
        if (!phones.length) {
          event++;
          afterId = 0;
        }
      }
    }

    if (!phones.length) {
      // On time: carry on from this moment. Late: from now, so old prayers are not sent.
      await this.scheduleNext(Date.now() - job.at <= MAX_LATE ? job.at : Date.now());
      return;
    }

    const payload = message(job.events[event]);
    await Promise.all(phones.map(phone => this.send(phone, payload)));

    await this.ctx.storage.put("job", { ...job, event, afterId: phones[phones.length - 1].id });
    await this.ctx.storage.setAlarm(Date.now()); // next batch straight away
  }

  async send(phone, payload) {
    try {
      const { origin } = new URL(phone.endpoint);
      const response = await fetch(phone.endpoint, {
        method: "POST",
        headers: {
          Authorization: await this.authorization(origin),
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          TTL: String(MAX_LATE / 1000),
          Urgency: "high"
        },
        body: await encrypt(JSON.stringify(payload), phone.p256dh, phone.auth)
      });
      await response.body?.cancel();
      // The person removed the app or blocked notifications
      if (response.status === 404 || response.status === 410) await this.remove(phone.endpoint);
      if (!response.ok) console.warn("push refused", origin, response.status);
      return response.ok;
    } catch (error) {
      console.warn("push failed", String(error));
      return false;
    }
  }

  async authorization(origin) {
    const saved = this.tokens.get(origin);
    if (saved && saved.until > Date.now()) return saved.value;
    const value = await vapidHeader(origin, await this.vapidKeys(), CONTACT);
    this.tokens.set(origin, { value, until: Date.now() + 6 * 3600_000 });
    return value;
  }
}
