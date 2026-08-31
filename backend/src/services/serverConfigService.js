import { logger } from "../utils/logger.js";
const state = {
    gamemode: null,
    difficulty: null,
    allowCheats: null,
    updatedAt: null,
};
/** Baca konfigurasi server yang terakhir diterima dari companion. */
export function getServerConfig() {
    return state;
}
/**
 * Perbarui konfigurasi server dari payload companion.
 * Field yang tidak dikirim dipertahankan (tidak di-reset ke null).
 */
export function updateServerConfig(input) {
    if (input.gamemode !== undefined)
        state.gamemode = input.gamemode ?? null;
    if (input.difficulty !== undefined) {
        state.difficulty = normalizeDifficulty(input.difficulty);
    }
    if (input.allowCheats !== undefined)
        state.allowCheats = input.allowCheats ?? null;
    state.updatedAt = new Date().toISOString();
    logger.info("Server config dari companion diperbarui", state);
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