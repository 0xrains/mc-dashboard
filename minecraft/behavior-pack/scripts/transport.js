// =====================================================================
// TOMODAKI Event Collector - transport event ke backend
//
// Mode: CONSOLE JSON BRIDGE SAJA.
//
// @minecraft/server-net DIHAPUS (masih beta & belum tersedia di BDS
// rilis saat ini). Semua event dikirim sebagai satu baris JSON dengan
// prefix `TOMODAKI_EVENT` ke console BDS. Proses eksternal
// (minecraft/companion/) membaca baris tersebut dan meneruskannya ke
// backend dashboard.
//
// Format baris: TOMODAKI_EVENT {"id":"...","type":"join","player":{...},...}
// =====================================================================

// Prefix yang dicari oleh Companion process (minecraft/companion/index.js).
export const CONSOLE_PREFIX = "TOMODAKI_EVENT";

let initialized = false;

/**
 * Inisialisasi transport. Dalam mode console bridge tidak ada setup
 * tambahan; fungsi disediakan agar API sama dengan main.js (await).
 */
export async function initializeTransport() {
  initialized = true;
  console.log("[TOMODAKI] Transport: console JSON bridge (HTTP nonaktif)");
  return "console";
}

/**
 * Kirim event ke backend: selalu output ke console BDS dengan prefix
 * `TOMODAKI_EVENT` agar dibaca oleh Companion process.
 */
export async function sendEvent(event) {
  let json;
  try {
    json = JSON.stringify(event);
  } catch (error) {
    console.error(`[TOMODAKI] Gagal serialize event: ${String(error?.message ?? error)}`);
    return;
  }
  console.log(`${CONSOLE_PREFIX} ${json}`);
}

/**
 * Status transport - untuk debugging dari main.js.
 */
export function getTransportStatus() {
  return { initialized, mode: "console", httpAvailable: false };
}
