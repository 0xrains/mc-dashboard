// =====================================================================
// TOMODAKI Companion - Log Bridge
// ---------------------------------------------------------------------
// Forward event collector (console JSON bridge) dari Bedrock Dedicated
// Server ke backend dashboard.
//
// Dua mode:
//   1. Mode file (Pterodactyl, DIREKOMENDASIKAN) - tail file log BDS:
//        LOG_FILE=/var/lib/pterodactyl/volumes/<UUID>/logs/tomodaki-console.log
//   2. Mode stdin (default) - BDS stdout di-pipe ke sini:
//        ./bedrock_server | node index.js
//
// Konfigurasi via environment ATAU file `.env` di folder script ini.
// Nilai env yang sudah diset (mis. via PM2 ecosystem) lebih diutamakan.
// =====================================================================

const path = require("node:path");
const fs = require("node:fs");
const readline = require("node:readline");

// ---------------------------------------------------------------------
// Muat `.env` dari folder script ini (tanpa dependensi eksternal).
// Tidak menimpa env yang sudah ada (mis. dari PM2 ecosystem).
// ---------------------------------------------------------------------
function loadDotEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  const text = fs.readFileSync(envPath, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    const q = val.charAt(0);
    if (
      (q === '"' || q === "'") &&
      val.length > 1 &&
      val.charAt(val.length - 1) === q
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadDotEnv();

// ---------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------
const BACKEND_URL =
  process.env.BACKEND_URL || "https://mcapi.rains.my.id/api/minecraft/events";
const EVENT_SECRET = process.env.EVENT_SECRET || "";
const LOG_FILE = process.env.LOG_FILE || "";
const RETRY_DELAY_MS = Number(process.env.RETRY_DELAY_MS || 2000);
const MAX_RETRIES = Number(process.env.MAX_RETRIES || 5);
const POLL_INTERVAL_MS = Number(process.env.POLL_INTERVAL_MS || 1000);
const MAX_QUEUE = Number(process.env.MAX_QUEUE || 2000);

const EVENT_PREFIX = "TOMODAKI_EVENT";

// ---------------------------------------------------------------------
// Default paths for server.properties & permissions.json
// ---------------------------------------------------------------------
function defaultPath(filename) {
  if (!LOG_FILE) return "";
  return path.resolve(path.dirname(LOG_FILE), "..", filename);
}

const SERVER_PROPERTIES_PATH =
  process.env.SERVER_PROPERTIES_PATH || defaultPath("server.properties");
const PERMISSIONS_PATH =
  process.env.PERMISSIONS_PATH || defaultPath("permissions.json");
const SERVER_INFO_POLL_INTERVAL_MS = Number(
  process.env.SERVER_INFO_POLL_INTERVAL_MS || 30000,
);

// URL ke endpoint server info — diturunkan dari BACKEND_URL (/events → /server-info)
function defaultServerInfoUrl() {
  return BACKEND_URL.replace(
    /\/api\/minecraft\/events$/,
    "/api/minecraft/server-info",
  );
}
const SERVER_INFO_URL = defaultServerInfoUrl();

// ---------------------------------------------------------------------
// Enrichment XUID dari log console BDS.
//
// `@minecraft/server` (versi 1.8.x) tidak mengekspos player.xuid, sehingga
// event dari behavior pack berisi xuid null. Namun BDS sendiri menulis
// XUID asli di console (line `Player connected`/`Player Spawned`).
// Kita kumpulkan peta nama -> xuid lalu isikan saat mengirim event.
// ---------------------------------------------------------------------
const xuidByName = new Map();

// Peta xuid -> role dari permissions.json (BDS)
// Contoh: { "2535438742660719": "Operator" }
const permissionsByXuid = new Map();

const XUID_RE_CONNECTED = /Player connected:\s*(.+?)\s*,\s*xuid:\s*(\d+)/i;
const XUID_RE_SPAWNED = /Player Spawned:\s*(.+?)\s+xuid:\s*(\d+)/i;

function extractXuid(line) {
  let m = line.match(XUID_RE_CONNECTED);
  if (m) {
    xuidByName.set(String(m[1]).trim(), m[2]);
    log(`XUID terdaftar (connected): ${m[1].trim()} = ${m[2]}`);
    return;
  }
  m = line.match(XUID_RE_SPAWNED);
  if (m) {
    xuidByName.set(String(m[1]).trim(), m[2]);
    log(`XUID terdaftar (spawned): ${m[1].trim()} = ${m[2]}`);
  }
}

function log(message) {
  console.log(
    `[TOMODAKI-COMPANION] ${new Date().toISOString()} ${message}`,
  );
}

function warn(message) {
  console.error(
    `[TOMODAKI-COMPANION] ${new Date().toISOString()} [WARN] ${message}`,
  );
}

// ---------------------------------------------------------------------
// Kirim JSON ke URL dengan retry/backoff terbatas
// ---------------------------------------------------------------------
async function sendJson(url, body) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(EVENT_SECRET ? { "X-Event-Secret": EVENT_SECRET } : {}),
        },
        body: JSON.stringify(body),
      });

      if (response.ok) {
        log(`OK ${url} (attempt ${attempt})`);
        return true;
      }

      // 4xx selain 429 tidak akan pernah berhasil - jangan retry
      if (
        response.status >= 400 &&
        response.status < 500 &&
        response.status !== 429
      ) {
        warn(
          `Ditolak backend (HTTP ${response.status}): ${JSON.stringify(body).slice(0, 160)}`,
        );
        return false;
      }
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    await new Promise((resolve) =>
      setTimeout(resolve, RETRY_DELAY_MS * attempt),
    );
  }

  warn(`Gagal setelah ${MAX_RETRIES} percobaan: ${lastError?.message ?? lastError}`);
  return false;
}

// ---------------------------------------------------------------------
// Antrian dalam-memory: proses satu-per-satu, buffer saat backend down.
// ---------------------------------------------------------------------
const queue = [];
let processing = false;

function enqueue(event) {
  if (queue.length >= MAX_QUEUE) {
    const dropped = queue.shift();
    warn(`Antrian penuh (${MAX_QUEUE}) - buang event tertua: ${dropped?.type ?? "?"}`);
  }
  queue.push(event);
  void processQueue();
}

async function processQueue() {
  if (processing) return;
  processing = true;
  while (queue.length) {
    const event = queue.shift();
    await sendJson(BACKEND_URL, event);
  }
  processing = false;
}

// ---------------------------------------------------------------------
// Parsing satu baris console BDS (cari prefix TOMODAKI_EVENT)
// ---------------------------------------------------------------------
function handleLine(line) {
  const idx = line.indexOf(EVENT_PREFIX);

  // Bukan baris event — cek apakah ini baris XUID dari console BDS.
  if (idx === -1) {
    extractXuid(line);
    return;
  }

  const start = line.indexOf("{", idx);
  if (start === -1) return;
  const json = line.slice(start).trim();
  try {
    const event = JSON.parse(json);
    if (!event || !event.type) return;

    // Isi xuid dari peta BDS jika event tidak membawa xuid.
    if (event.player && !event.player.xuid) {
      const mapped = xuidByName.get(String(event.player.name));
      if (mapped) event.player.xuid = mapped;
    }

    // Isi role dari permissions.json (BDS) jika player membawa xuid.
    // Player yang tidak terdaftar → role dihilangkan (backend default "Member").
    if (event.player && event.player.xuid) {
      const role = permissionsByXuid.get(String(event.player.xuid));
      if (role) event.player.role = role;
    }

    enqueue(event);
  } catch {
    warn(`JSON tidak valid: ${line.slice(0, 120)}`);
  }
}

// ---------------------------------------------------------------------
// Mode stdin (BDS stdout dipipe langsung)
// ---------------------------------------------------------------------
function startStdin() {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on("line", handleLine);
  log("Mode stdin - membaca BDS stdout...");
}

// ---------------------------------------------------------------------
// Mode file (tail log BDS) - tahan baris terpotong antar chunk & rotasi
// ---------------------------------------------------------------------
function startFileTail() {
  let position = 0;
  let pending = "";

  if (fs.existsSync(LOG_FILE)) {
    position = fs.statSync(LOG_FILE).size; // mulai dari akhir file
  }
  log(`Mode file - tail ${LOG_FILE}`);

  function readOnce() {
    try {
      const stats = fs.statSync(LOG_FILE);
      if (stats.size < position) {
        position = 0;
        pending = ""; // file dirotasi/truncate
      }
      if (stats.size === position) return;

      const fd = fs.openSync(LOG_FILE, "r");
      const buffer = Buffer.alloc(stats.size - position);
      fs.readSync(fd, buffer, 0, buffer.length, position);
      fs.closeSync(fd);
      position = stats.size;

      pending += buffer.toString("utf8");
      const parts = pending.split("\n");
      pending = parts.pop(); // baris terakhir bisa terpotong - tahan dulu
      for (const line of parts) handleLine(line);
    } catch (err) {
      // file belum ada / sedang ditulis / akses ditolak - coba lagi nanti
    }
  }

  readOnce();
  setInterval(readOnce, POLL_INTERVAL_MS);
}

// ---------------------------------------------------------------------
// Server properties — baca 3 key: gamemode / difficulty / allow-cheats
// ---------------------------------------------------------------------
let lastSentServerInfo = "";

function readServerProperties() {
  if (!SERVER_PROPERTIES_PATH) return null;
  try {
    const text = fs.readFileSync(SERVER_PROPERTIES_PATH, "utf8");
    const map = {};
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const value = line.slice(eq + 1).trim();
      map[key] = value;
    }
    return {
      gamemode: map.gamemode || null,
      difficulty: map.difficulty || null,
      allowCheats: map["allow-cheats"] === "true",
    };
  } catch {
    // File belum ada / sedang ditulis / akses ditolak — coba lagi nanti.
    return null;
  }
}

async function sendServerInfo() {
  if (!SERVER_PROPERTIES_PATH) return;
  const info = readServerProperties();
  if (!info) return;
  const payload = JSON.stringify(info);
  if (payload === lastSentServerInfo) return; // tidak berubah — skip
  const ok = await sendJson(SERVER_INFO_URL, info);
  if (ok) {
    lastSentServerInfo = payload;
    log(`Server info terkirim: ${payload}`);
  }
}

// ---------------------------------------------------------------------
// Permissions — baca role player dari permissions.json (BDS)
// Format: [ { "permission": "operator", "xuid": "..." }, ... ]
// Role = nilai `permission` dengan huruf pertama kapital, mis. "Operator".
// Player yang tidak ada di file → default "Member" (di backend).
// ---------------------------------------------------------------------
function capitalize(value) {
  if (!value) return value;
  return String(value).charAt(0).toUpperCase() + String(value).slice(1);
}

function readPermissions() {
  if (!PERMISSIONS_PATH) return false;
  try {
    const text = fs.readFileSync(PERMISSIONS_PATH, "utf8");
    const data = JSON.parse(text);
    if (!Array.isArray(data)) return false;

    permissionsByXuid.clear();
    for (const entry of data) {
      if (!entry || typeof entry !== "object") continue;
      const xuid = entry.xuid ? String(entry.xuid) : "";
      const permission = entry.permission ? String(entry.permission) : "";
      if (xuid && permission) {
        permissionsByXuid.set(xuid, capitalize(permission));
      }
    }
    log(
      `Permissions dimuat dari ${PERMISSIONS_PATH}: ${permissionsByXuid.size} role`,
    );
    return true;
  } catch (error) {
    // File belum ada / rusak / akses ditolak — semua player default "Member".
    return false;
  }
}

// ---------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------
log(`Backend: ${BACKEND_URL}`);
log(`Mode: ${LOG_FILE ? "file" : "stdin"}`);
if (EVENT_SECRET) {
  log("Autentikasi: X-Event-Secret (dikonfigurasi)");
} else {
  warn("EVENT_SECRET kosong - event akan ditolak backend (503/401)!");
}

// Push konfigurasi server (game/difficulty/allow-cheats) saat start + berkala.
if (SERVER_PROPERTIES_PATH) {
  log(`Server properties: ${SERVER_PROPERTIES_PATH}`);
  log(`Server info endpoint: ${SERVER_INFO_URL}`);
  void sendServerInfo();
  setInterval(() => void sendServerInfo(), SERVER_INFO_POLL_INTERVAL_MS);
} else {
  warn("SERVER_PROPERTIES_PATH tidak tersedia - difficulty tidak akan tampil");
}

// Push role player dari permissions.json saat start + berkala.
if (PERMISSIONS_PATH) {
  log(`Permissions: ${PERMISSIONS_PATH}`);
  readPermissions();
  setInterval(() => readPermissions(), SERVER_INFO_POLL_INTERVAL_MS);
} else {
  warn("PERMISSIONS_PATH tidak tersedia - role player default 'Member'");
}

if (LOG_FILE) {
  startFileTail();
} else {
  startStdin();
}

process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
