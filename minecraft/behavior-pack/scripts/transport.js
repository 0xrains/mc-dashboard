// =====================================================================
// TOMODAKI Event Collector — transport event ke backend
//
// Strategi komunikasi (didokumentasikan sesuai TASK 18):
//   1. HTTP POST via @minecraft/server-net  — jika tersedia & diaktifkan
//   2. Fallback console JSON bridge         — paling stabil di BDS
//
// Catatan: @minecraft/server-net sering TIDAK diaktifkan di BDS,
// sehingga transport HTTP dipakai best-effort. Console bridge selalu
// aktif sebagai cadangan.
// =====================================================================

// ---------------------------------------------------------------------------
// KONFIGURASI — WAJIB diisi sebelum deploy ke BDS
// ---------------------------------------------------------------------------

// URL endpoint backend dashboard. HARUS reachable dari server BDS.
// - Jika API berjalan di mesin SAMA dengan BDS: http://localhost:3001/api/minecraft/events
// - Jika API di mesin lain (PC lokal / VPS terpisah): pakai IP publik / domain
//   Contoh (ngrok dev): https://xxxx-xxx-xxx-xxx-xxx.ngrok-free.app/api/minecraft/events
//   Contoh (production): https://api.rains.my.id/api/minecraft/events
const BACKEND_URL = "http://localhost:3001/api/minecraft/events";

// Secret autentikasi. WAJIB sama dengan MINECRAFT_EVENT_SECRET di .env backend.
// JANGAN commit secret asli ke repository — setel sebelum deploy.
const BACKEND_SECRET = "965e90f092aff9e89d7a9f6582c43a5697bb0a1e8a1b08c3cbb7bae0ea23c163";

let httpModule = null;

export async function initializeTransport() {
  try {
    httpModule = await import("@minecraft/server-net");
    console.log("[TOMODAKI] Transport HTTP tersedia (@minecraft/server-net)");
  } catch {
    httpModule = null;
    console.log(
      "[TOMODAKI] Transport HTTP tidak tersedia — memakai console JSON bridge",
    );
  }
}

/**
 * Kirim event ke backend.
 * Jika HTTP berhasil → selesai. Jika gagal/tidak tersedia → console bridge.
 */
export async function sendEvent(event) {
  if (httpModule !== null) {
    const ok = await sendHttp(event);
    if (ok) return;
  }

  // Fallback: JSON line di console (prefix khusus untuk diparsing).
  console.log(`TOMODAKI_EVENT ${JSON.stringify(event)}`);
}

async function sendHttp(event) {
  if (!BACKEND_URL) return false;

  try {
    const { httpRequest, HttpRequest, HttpRequestMethod, HttpHeader } =
      httpModule;

    const request = new HttpRequest(BACKEND_URL);
    request.method = HttpRequestMethod.Post;
    request.headers = [new HttpHeader("Content-Type", "application/json")];
    if (BACKEND_SECRET) {
      request.headers.push(new HttpHeader("X-Event-Secret", BACKEND_SECRET));
    }
    request.body = JSON.stringify(event);

    const response = await httpRequest(request);
    const ok = response.status >= 200 && response.status < 300;
    if (!ok) {
      console.warn(
        `[TOMODAKI] HTTP transport: status ${response.status} (${response.body ?? ""})`,
      );
    }
    return ok;
  } catch (error) {
    console.warn(`[TOMODAKI] HTTP transport gagal: ${error?.message ?? error}`);
    return false;
  }
}
