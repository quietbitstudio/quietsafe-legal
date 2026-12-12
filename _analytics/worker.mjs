import { DurableObject } from "cloudflare:workers";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const deriveKey = promisify(scrypt);
const passwordCost = { N: 32_768, r: 8, p: 3, maxmem: 40 * 1024 * 1024 };
const sessionDuration = 2 * 60 * 60 * 1000;
const loginWindow = 15 * 60 * 1000;
const ranges = new Map([
  ["today", [0, 0]],
  ["yesterday", [-1, -1]],
  ["7", [-6, 0]],
  ["14", [-13, 0]],
  ["30", [-29, 0]],
  ["90", [-89, 0]],
  ["year", [-364, 0]]
]);
const routes = new Map([
  ["/view", "POST"],
  ["/setup-status", "GET"],
  ["/setup", "POST"],
  ["/login", "POST"],
  ["/logout", "POST"],
  ["/stats", "GET"]
]);
const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" });

function pragueDay() {
  return dayFormat.format(new Date());
}

function offsetDay(day, offset) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function digest(value) {
  return createHash("sha256").update(value).digest();
}

function hashPassword(password, salt) {
  return deriveKey(password, salt, 32, passwordCost);
}

async function readJson(request) {
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json") || !request.body) {
    return null;
  }
  const reader = request.body.getReader();
  const buffer = new Uint8Array(4096);
  let length = 0;
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      if (length + chunk.value.length > buffer.length) {
        await reader.cancel();
        return null;
      }
      buffer.set(chunk.value, length);
      length += chunk.value.length;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length)));
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS daily (day TEXT PRIMARY KEY, views INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tracking (id INTEGER PRIMARY KEY, started TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS admin (id INTEGER PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS login_limit (id INTEGER PRIMARY KEY, until INTEGER NOT NULL, attempts INTEGER NOT NULL);
    `);
  }

  recordView() {
    const day = pragueDay();
    if (day !== this.maintenanceDay) {
      this.sql.exec("INSERT OR IGNORE INTO tracking VALUES (1, ?)", day);
      this.sql.exec("DELETE FROM daily WHERE day < ?", offsetDay(day, -364));
      this.maintenanceDay = day;
    }
    this.sql.exec(
      "INSERT INTO daily VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET views = views + 1",
      day
    );
    return json({ recorded: true });
  }

  allowLogin() {
    const now = Date.now();
    const limit = this.sql.exec("SELECT until, attempts FROM login_limit WHERE id = 1").toArray()[0];
    if (!limit || limit.until <= now) {
      this.sql.exec("INSERT OR REPLACE INTO login_limit VALUES (1, ?, 1)", now + loginWindow);
    } else {
      if (limit.attempts >= 10) return false;
      this.sql.exec("UPDATE login_limit SET attempts = attempts + 1 WHERE id = 1");
    }
    return true;
  }

  createSession() {
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();
    this.sql.exec("DELETE FROM sessions WHERE expires <= ?", now);
    this.sql.exec("INSERT INTO sessions VALUES (?, ?)", digest(token).toString("hex"), now + sessionDuration);
    return json({ token });
  }

  hasAdmin() {
    return this.sql.exec("SELECT 1 FROM admin WHERE id = 1").toArray().length > 0;
  }

  async setup(request) {
    if (this.hasAdmin()) {
      return json({ error: "setup_complete" }, 409);
    }
    const body = await readJson(request);
    const setupKey = this.env.ADMIN_SETUP_KEY;
    if (!setupKey || setupKey.length < 32 || typeof body?.code !== "string" ||
        !timingSafeEqual(digest(body.code), digest(setupKey))) {
      return json({ error: "invalid_setup" }, 403);
    }
    if (typeof body.password !== "string" || body.password.length < 8 ||
        Buffer.byteLength(body.password) > 256 || body.password !== body.confirm) {
      return json({ error: "invalid_password" }, 400);
    }
    const salt = randomBytes(16);
    const hash = await hashPassword(body.password, salt);
    const inserted = this.sql.exec(
      "INSERT OR IGNORE INTO admin VALUES (1, ?, ?) RETURNING id",
      salt.toString("hex"),
      hash.toString("hex")
    ).toArray();
    if (inserted.length === 0) return json({ error: "setup_complete" }, 409);
    this.sql.exec("DELETE FROM login_limit");
    return this.createSession();
  }

  async login(request) {
    const body = await readJson(request);
    const admin = this.sql.exec("SELECT salt, hash FROM admin WHERE id = 1").toArray()[0];
    if (!admin || typeof body?.password !== "string" || Buffer.byteLength(body.password) > 256) {
      return json({ error: "invalid_login" }, 401);
    }
    if (!this.allowLogin()) return json({ error: "rate_limit" }, 429);
    const hash = await hashPassword(body.password, Buffer.from(admin.salt, "hex"));
    if (!timingSafeEqual(hash, Buffer.from(admin.hash, "hex"))) {
      return json({ error: "invalid_login" }, 401);
    }
    this.sql.exec("DELETE FROM login_limit");
    return this.createSession();
  }

  sessionId(request) {
    const authorization = request.headers.get("Authorization");
    if (!authorization || !/^Bearer [A-Za-z0-9_-]{43}$/.test(authorization)) return null;
    const id = digest(authorization.slice(7)).toString("hex");
    const session = this.sql.exec(
      "SELECT expires FROM sessions WHERE id = ? AND expires > ?", id, Date.now()
    ).toArray()[0];
    return session ? id : null;
  }

  stats(period) {
    const range = ranges.get(period);
    if (!range) return json({ error: "invalid_period" }, 400);
    const today = pragueDay();
    const first = offsetDay(today, range[0]);
    const last = offsetDay(today, range[1]);
    const started = this.sql.exec("SELECT started FROM tracking WHERE id = 1").toArray()[0]?.started;
    const counts = new Map(this.sql.exec(
      "SELECT day, views FROM daily WHERE day BETWEEN ? AND ?", first, last
    ).toArray().map(row => [row.day, row.views]));
    const days = [];
    for (let day = first; day <= last; day = offsetDay(day, 1)) {
      days.push({ day, views: started && day >= started ? (counts.get(day) ?? 0) : null });
    }
    return json({
      from: first,
      to: last,
      total: days.some(day => day.views !== null)
        ? days.reduce((sum, day) => sum + (day.views ?? 0), 0)
        : null,
      days
    });
  }

  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/view") return this.recordView();
    if (url.pathname === "/setup-status") {
      return json({ available: this.env.ADMIN_SETUP_KEY?.length >= 32 && !this.hasAdmin() });
    }
    if (url.pathname === "/setup") return this.setup(request);
    if (url.pathname === "/login") return this.login(request);

    const session = this.sessionId(request);
    if (!session) return json({ error: "unauthenticated" }, 401);
    if (url.pathname === "/logout") {
      this.sql.exec("DELETE FROM sessions WHERE id = ?", session);
      return json({ signedOut: true });
    }
    return this.stats(url.searchParams.get("period"));
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (origin !== env.SITE_ORIGIN) return json({ error: "forbidden" }, 403);
    const method = routes.get(new URL(request.url).pathname);
    const headers = {
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin",
      "Cache-Control": "no-store"
    };
    if (!method) return new Response(null, { status: 404, headers });
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          ...headers,
          "Access-Control-Allow-Methods": method,
          "Access-Control-Allow-Headers": "Authorization, Content-Type"
        }
      });
    }
    if (request.method !== method) return new Response(null, { status: 405, headers });
    let response;
    try {
      response = await env.STATS.getByName("public-site").fetch(request);
    } catch {
      return Response.json({ error: "unavailable" }, { status: 503, headers });
    }
    const result = new Response(response.body, response);
    for (const [name, value] of Object.entries(headers)) result.headers.set(name, value);
    return result;
  }
};
