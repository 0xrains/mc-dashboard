// =====================================================================
// TOMODAKI Companion — Log Bridge
// ---------------------------------------------------------------------
// Forward event collector (console JSON bridge) dari Bedrock Server ke
// backend dashboard.
//
// Dua mode:
//   1. Mode stdin (default)  — BDS stdout di-pipe ke sini:
//        ./bedrock_server | node index.js
//   2. Mode file (Pterodactyl) — tail `logs/latest.log` BDS:
//        LOG_FILE=/path/bds/logs/latest.log node index.js
//
// Konfigurasi via environment (lihat .env.example).
// =====================================================================

const readline = require("node:readline");
const fs = require("node:fs");

const BACKEND_URL =
  process.env.BACKEND_URL || "http://localhost:3001/api/minecraft/events";
const EVENT_SECRET = process.env.EVENT_SECRET || "";
const LOG_FILE = process.env.LOG_FILE || ""; // path ke logs/latest.log BDS
const RETRY_DELAY_MS = Number(process.env.RETRY_DELAY_MS || 2000);
const MAX_RETRIES = Number(process.env.MAX_RETRIES || 5);

const EVENT_PREFIX = "TOMODAKI_EVENT ";

function log(message) {
  console.log(`[TOMODAKI-COMPANION] ${new Date().toISOString()} ${message}`);
}

// ---------------------------------------------------------------------
// Kirim event ke backend dengan retry/backoff terbatas
// ---------------------------------------------------------------------
async function sendEvent(event) {
  let lastError;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(BACKEND_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(EVENT_SECRET ? { "X-Event-Secret": EVENT_SECRET } : {}),
        },
        body: JSON.stringify(event),
      });

      if (response.ok) {
        log(`OK ${event.type} ${event.player?.name ?? ""} (attempt ${attempt})`);
        return true;
      }

      // 4xx selain 429 tidak akan berhasil — jangan retry
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        log(
          `Ditolak backend (HTTP ${response.status}): ${JSON.stringify(event).slice(0, 120)}`,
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

  log(`Gagal setelah ${MAX_RETRIES} percobaan: ${lastError?.message ?? lastError}`);
  return false;
}

// ---------------------------------------------------------------------
// Parsing baris console BDS
// ---------------------------------------------------------------------
function handleLine(line) {
  const idx = line.indexOf(EVENT_PREFIX);
  if (idx === -1) return;

  const json = line.slice(idx + EVENT_PREFIX.length).trim();
  try {
    const event = JSON.parse(json);
    // fire-and-forget — retry internal di sendEvent
    void sendEvent(event);
  } catch {
    log(`JSON tidak valid: ${line.slice(0, 120)}`);
  }
}

// ---------------------------------------------------------------------
// Mode stdin
// ---------------------------------------------------------------------
function startStdin() {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on("line", handleLine);
  log("Mode stdin — membaca BDS stdout...");
}

// ---------------------------------------------------------------------
// Mode file (tail logs/latest.log, untuk BDS di bawah Pterodactyl)
// ---------------------------------------------------------------------
function startFileTail() {
  let position = 0;
  if (fs.existsSync(LOG_FILE)) {
    position = fs.statSync(LOG_FILE).size; // mulai dari akhir file
  }
  log(`Mode file — tail ${LOG_FILE}`);

  setInterval(() => {
    try {
      const stats = fs.statSync(LOG_FILE);
      if (stats.size < position) position = 0; // file dirotasi
      if (stats.size === position) return;

      const fd = fs.openSync(LOG_FILE, "r");
      const buffer = Buffer.alloc(stats.size - position);
      fs.readSync(fd, buffer, 0, buffer.length, position);
      fs.closeSync(fd);
      position = stats.size;

      for (const line of buffer.toString("utf8").split("\n")) {
        handleLine(line);
      }
    } catch {
      // file belum ada / sedang ditulis — lewati, coba lagi di iterasi berikutnya
    }
  }, 1000);
}

log(`Backend: ${BACKEND_URL}`);
if (LOG_FILE) {
  startFileTail();
} else {
  startStdin();
}