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
// Konfigurasi
// ---------------------------------------------------------------------
const BACKEND_URL =
  process.env.BACKEND_URL || "http://localhost:3001/api/minecraft/events";
const EVENT_SECRET = process.env.EVENT_SECRET || "";
const LOG_FILE = process.env.LOG_FILE || "";
const RETRY_DELAY_MS = Number(process.env.RETRY_DELAY_MS || 2000);
const MAX_RETRIES = Number(process.env.MAX_RETRIES || 5);
const POLL_INTERVAL_MS = Number(process.env.POLL_INTERVAL_MS || 1000);
const MAX_QUEUE = Number(process.env.MAX_QUEUE || 2000);

const EVENT_PREFIX = "TOMODAKI_EVENT";

// ---------------------------------------------------------------------
// Server properties (gamemode / difficulty / allow-cheats)
// ---------------------------------------------------------------------
// Companion berjalan di host VPS B, sehingga bisa membaca `server.properties`
// dari volume Pterodactyl. Path default diturunkan dari folder LOG_FILE:
//   LOG_FILE            = .../volumes/<UUID>/logs/tomodaki-console.log
//   server.properties   = .../volumes/<UUID>/server.properties
function defaultServerPropertiesPath() {
  if (!LOG_FILE) return "";
  return path.resolve(path.dirname(LOG_FILE), "..", "server.properties");
}

const SERVER_PROPERTIES_PATH =
  process.env.SERVER_PROPERTIES_PATH || defaultServerPropertiesPath();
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

if (LOG_FILE) {
  startFileTail();
} else {
  startStdin();
}

process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
