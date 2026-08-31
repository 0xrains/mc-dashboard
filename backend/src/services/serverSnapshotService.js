// ---------------------------------------------------------------------------
// createSnapshot — simpan snapshot server
// ---------------------------------------------------------------------------
export async function createSnapshot(client, data) {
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
export async function getHistory(client, since, maxPoints = 500) {
    const rows = await client.serverSnapshot.findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "asc" },
    });
    return downsample(rows, maxPoints);
}
/** Sampel merata agar jumlah titik tidak melebihi `max`. */
function downsample(rows, max) {
    if (rows.length <= max)
        return rows;
    if (max <= 1)
        return rows.slice(0, max);
    const step = (rows.length - 1) / (max - 1);
    const out = [];
    for (let i = 0; i < max; i++) {
        const idx = Math.round(i * step);
        out.push(rows[idx]);
    }
    return out;
}
// ---------------------------------------------------------------------------
// getLatestSnapshot — snapshot terbaru
// ---------------------------------------------------------------------------
export async function getLatestSnapshot(client) {
    return client.serverSnapshot.findFirst({
        orderBy: { createdAt: "desc" },
    });
}
//# sourceMappingURL=serverSnapshotService.js.map