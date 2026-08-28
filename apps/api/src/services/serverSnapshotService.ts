import type { DbClient } from "./playerService.js";

// ---------------------------------------------------------------------------
// createSnapshot — simpan snapshot server
// ---------------------------------------------------------------------------
export async function createSnapshot(
  client: DbClient,
  data: {
    onlinePlayers: number;
    maxPlayers: number;
    cpuPercent?: number | null;
    memoryBytes?: bigint | number | null;
    diskBytes?: bigint | number | null;
  },
) {
  return client.serverSnapshot.create({
    data: {
      onlinePlayers: data.onlinePlayers,
      maxPlayers: data.maxPlayers,
      cpuPercent: data.cpuPercent ?? null,
      memoryBytes: data.memoryBytes != null ? BigInt(data.memoryBytes) : null,
      diskBytes: data.diskBytes != null ? BigInt(data.diskBytes) : null,
    },
  });
}

// ---------------------------------------------------------------------------
// getHistory — ambil snapshot dalam rentang waktu (di-downsample ke maxPoints)
// ---------------------------------------------------------------------------
export async function getHistory(
  client: DbClient,
  since: Date,
  maxPoints = 500,
) {
  const rows = await client.serverSnapshot.findMany({
    where: { createdAt: { gte: since } },
    orderBy: { createdAt: "asc" },
  });
  return downsample(rows, maxPoints);
}

/** Sampel merata agar jumlah titik tidak melebihi `max`. */
function downsample<T>(rows: T[], max: number): T[] {
  if (rows.length <= max) return rows;
  if (max <= 1) return rows.slice(0, max);

  const step = (rows.length - 1) / (max - 1);
  const out: T[] = [];
  for (let i = 0; i < max; i++) {
    const idx = Math.round(i * step);
    out.push(rows[idx] as T);
  }
  return out;
}

// ---------------------------------------------------------------------------
// getLatestSnapshot — snapshot terbaru
// ---------------------------------------------------------------------------
export async function getLatestSnapshot(client: DbClient) {
  return client.serverSnapshot.findFirst({
    orderBy: { createdAt: "desc" },
  });
}