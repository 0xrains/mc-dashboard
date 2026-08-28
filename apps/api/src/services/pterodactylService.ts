import type { ServerResources } from "@tomodaki/shared";
import { AppError } from "../lib/app-error.js";

// ---------------------------------------------------------------------------
// Pterodactyl Client API service (READ-ONLY — tanpa tombol start/stop/restart)
//
// Credential (PTERODACTYL_API_KEY) TIDAK pernah dikirim ke frontend.
// Service membaca konfigurasi dari process.env (dimuat oleh config/env.ts).
// ---------------------------------------------------------------------------

const REQUEST_TIMEOUT_MS = 10000;
const MAX_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 500;

// ---------------------------------------------------------------------------
// Konfigurasi
// ---------------------------------------------------------------------------

export function isPterodactylConfigured(): boolean {
  return Boolean(
    process.env.PTERODACTYL_URL &&
      process.env.PTERODACTYL_API_KEY &&
      process.env.PTERODACTYL_SERVER_ID,
  );
}

interface PterodactylConfig {
  url: string;
  apiKey: string;
  serverId: string;
}

function getConfig(): PterodactylConfig {
  const url = process.env.PTERODACTYL_URL;
  const apiKey = process.env.PTERODACTYL_API_KEY;
  const serverId = process.env.PTERODACTYL_SERVER_ID;

  if (!url || !apiKey || !serverId) {
    throw new AppError(
      503,
      "PTERODACTYL_NOT_CONFIGURED",
      "Pterodactyl belum dikonfigurasi (PTERODACTYL_URL / API_KEY / SERVER_ID)",
    );
  }

  return {
    url: url.replace(/\/+$/, ""),
    apiKey,
    serverId,
  };
}

// ---------------------------------------------------------------------------
// HTTP request dengan timeout + retry terbatas
// - Retry untuk error 5xx dan error jaringan/timeout.
// - Tidak retry untuk error 4xx (mis. auth salah).
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request<T>(path: string): Promise<T> {
  const { url, apiKey } = getConfig();
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      let response: Response;
      try {
        response = await fetch(`${url}/api/client${path}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            Accept: "application/vnd.pterodactyl.v1+json",
          },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (!response.ok) {
        throw new AppError(
          response.status,
          "PTERODACTYL_API_ERROR",
          `Pterodactyl API error (HTTP ${response.status})`,
        );
      }

      return (await response.json()) as T;
    } catch (error) {
      lastError = error;
      const isServerError = error instanceof AppError && error.statusCode >= 500;
      const isTransient = !(error instanceof AppError); // jaringan/timeout

      if ((isServerError || isTransient) && attempt < MAX_RETRIES) {
        await sleep(RETRY_BASE_DELAY_MS * (attempt + 1));
        continue;
      }
      break;
    }
  }

  throw lastError;
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

/** Ambil telemetri resource server (normalisasi). Coba /utilization dulu (punya limit), fallback /resources. */
export async function getServerResources(): Promise<ServerResources> {
  const serverId = getConfig().serverId;

  try {
    const data = await request<unknown>(`/servers/${serverId}/utilization`);
    return normalizeResources(data);
  } catch {
    const data = await request<unknown>(`/servers/${serverId}/resources`);
    return normalizeResources(data);
  }
}
// ---------------------------------------------------------------------------
// Normalisasi response → ServerResources
// Mendukung format /utilization dan /resources secara defensif.
// ---------------------------------------------------------------------------

export function normalizeResources(raw: unknown): ServerResources {
  const attrs = isRecord(raw) && isRecord(raw.attributes) ? raw.attributes : {};
  const resources = isRecord(attrs.resources) ? attrs.resources : {};
  const cpu = isRecord(attrs.cpu) ? attrs.cpu : {};
  const memory = isRecord(attrs.memory) ? attrs.memory : {};
  const disk = isRecord(attrs.disk) ? attrs.disk : {};
  const network = isRecord(attrs.network) ? attrs.network : {};

  return {
    state: firstString(attrs.current_state, attrs.state) ?? "unknown",
    cpuPercent:
      num(cpu.current) ??
      num(attrs.cpu_absolute) ??
      num(resources.cpu_absolute) ??
      num(attrs.cpu_util) ??
      num(resources.cpu_util) ??
      null,
    memoryBytes:
      num(memory.current) ??
      num(resources.memory_bytes) ??
      num(attrs.memory_bytes) ??
      null,
    memoryLimitBytes: num(memory.limit) ?? null,
    diskBytes:
      num(disk.current) ??
      num(resources.disk_bytes) ??
      num(attrs.disk_bytes) ??
      null,
    diskLimitBytes: num(disk.limit) ?? null,
    networkRxBytes:
      num(network.rx_bytes) ??
      num(resources.network_rx_bytes) ??
      num(attrs.network_rx_bytes) ??
      null,
    networkTxBytes:
      num(network.tx_bytes) ??
      num(resources.network_tx_bytes) ??
      num(attrs.network_tx_bytes) ??
      null,
    uptimeSeconds:
      num(attrs.uptime) ?? num(resources.uptime) ?? null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim() !== "") return value;
  }
  return null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
