import { prisma } from "../lib/prisma.js";
import { logger } from "../utils/logger.js";
// ---------------------------------------------------------------------------
// Server Config — konfigurasi & versi server terakhir (persist di DB)
//
// Disimpan agar gamemode/difficulty/allowCheats/version tetap tampil di
// dashboard walaupun server Minecraft sedang offline ATAU backend restart.
// State in-memory dipakai sebagai cache; DB sebagai source of truth.
// ---------------------------------------------------------------------------
const state = {
    gamemode: null,
    difficulty: null,
    allowCheats: null,
    version: null,
    worldDay: null,
    updatedAt: null,
};
let loaded = false;
/** Muat config persisten dari DB sekali per proses. Gagal DB → lanjut in-memory. */
async function ensureLoaded() {
    if (loaded)
        return;
    loaded = true;
    try {
        const row = await prisma.serverConfig.findUnique({ where: { id: 1 } });
        if (row) {
            state.gamemode = row.gamemode ?? null;
            state.difficulty = row.difficulty ?? null;
            state.allowCheats = row.allowCheats ?? null;
            state.version = row.version ?? null;
            state.worldDay = row.worldDay ?? null;
            state.updatedAt = row.updatedAt?.toISOString() ?? null;
        }
    }
    catch (error) {
        logger.warn("Gagal memuat ServerConfig dari DB — pakai in-memory saja", {
            error: String(error),
        });
    }
}
/** Baca konfigurasi server terakhir (cache in-memory, dimuat dari DB). */
export async function getServerConfig() {
    await ensureLoaded();
    return state;
}
async function persistConfig() {
    try {
        await prisma.serverConfig.upsert({
            where: { id: 1 },
            update: {
                gamemode: state.gamemode,
                difficulty: state.difficulty,
                allowCheats: state.allowCheats,
            },
            create: {
                id: 1,
                gamemode: state.gamemode,
                difficulty: state.difficulty,
                allowCheats: state.allowCheats,
                version: state.version,
            },
        });
    }
    catch (error) {
        logger.warn("Gagal menyimpan ServerConfig ke DB — tetap di in-memory", {
            error: String(error),
        });
    }
}
/**
 * Perbarui konfigurasi server dari payload companion (server.properties).
 * Field yang tidak dikirim dipertahankan (tidak di-reset ke null).
 * Field `version` TIDAK diubah di sini (dikelola oleh updateServerVersion).
 */
export async function updateServerConfig(input) {
    await ensureLoaded();
    if (input.gamemode !== undefined)
        state.gamemode = input.gamemode ?? null;
    if (input.difficulty !== undefined) {
        state.difficulty = normalizeDifficulty(input.difficulty);
    }
    if (input.allowCheats !== undefined)
        state.allowCheats = input.allowCheats ?? null;
    state.updatedAt = new Date().toISOString();
    await persistConfig();
    logger.info("Server config dari companion diperbarui", state);
    return state;
}
/**
 * Simpan versi server terakhir yang berhasil di-ping (dipanggil saat online).
 * Hanya menulis ke DB saat nilai berubah.
 */
export async function updateServerVersion(version) {
    await ensureLoaded();
    if (!version || version === "Unknown" || version === state.version)
        return state;
    state.version = version;
    state.updatedAt = new Date().toISOString();
    try {
        await prisma.serverConfig.upsert({
            where: { id: 1 },
            update: { version: state.version },
            create: {
                id: 1,
                gamemode: state.gamemode,
                difficulty: state.difficulty,
                allowCheats: state.allowCheats,
                version: state.version,
            },
        });
    }
    catch (error) {
        logger.warn("Gagal menyimpan versi server ke DB — tetap di in-memory", {
            error: String(error),
        });
    }
    return state;
}
/**
 * Simpan world day terakhir dari behavior pack. Hanya menulis ke DB saat
 * nilai berubah (atau null → first time).
 */
export async function updateWorldDay(day) {
    await ensureLoaded();
    if (day === state.worldDay)
        return state;
    state.worldDay = Number.isInteger(day) ? day : null;
    state.updatedAt = new Date().toISOString();
    try {
        await prisma.serverConfig.upsert({
            where: { id: 1 },
            update: { worldDay: state.worldDay },
            create: {
                id: 1,
                gamemode: state.gamemode,
                difficulty: state.difficulty,
                allowCheats: state.allowCheats,
                version: state.version,
                worldDay: state.worldDay,
            },
        });
    }
    catch (error) {
        logger.warn("Gagal menyimpan world day ke DB — tetap di in-memory", {
            error: String(error),
        });
    }
    return state;
}
/** Nilai difficulty yang valid di Minecraft (untuk fallback / raw guard). */
export function normalizeDifficulty(value) {
    if (!value)
        return null;
    const v = value.trim().toLowerCase();
    if (["peaceful", "easy", "normal", "hard"].includes(v))
        return v;
    return null;
}
//# sourceMappingURL=serverConfigService.js.map
