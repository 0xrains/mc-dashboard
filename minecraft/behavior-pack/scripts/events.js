// =====================================================================
// TOMODAKI Event Collector — helper untuk membangun & menormalisasi event
// =====================================================================

let sequence = 0;

/**
 * Daftar item yang dilacak untuk statistik "Total item yang pernah didapat".
 * Nilai adalah id item Minecraft (typeId ItemStack).
 */
export const TRACKED_ITEMS = [
  "minecraft:iron_ingot",
  "minecraft:gold_ingot",
  "minecraft:diamond",
  "minecraft:emerald",
];

/**
 * Ambil identitas player dengan strategi fallback.
 *
 * Prioritas identitas stabil:
 *   1. player.xuid        — jika tersedia (identitas paling stabil)
 *   2. player.id          — di BDS, untuk player sering merupakan unique id / XUID
 *   3. null               — backend memakai `name` sebagai fallback
 *
 * Aturan TASK 11: jangan gunakan nama sebagai satu-satunya primary key
 * selama identifier stabil (XUID) tersedia.
 */
export function getPlayerIdentity(player) {
  if (!player) return { name: undefined, xuid: null };

  // Stringify agar menerima xuid bertipe number maupun string.
  // TIDAK memakai player.id sebagai XUID — di BDS id adalah ID runtime,
  // bukan identitas stabil (bisa berbeda tiap sesi).
  const xuid =
    player.xuid != null && String(player.xuid) !== ""
      ? String(player.xuid)
      : null;

  return { name: player.name, xuid };
}

/**
 * Normalisasi id dimension Minecraft → nilai kanonik.
 * Contoh: "minecraft:nether" → "nether"
 */
export function normalizeDimension(dimensionId) {
  if (!dimensionId) return "unknown";
  const id = dimensionId.toLowerCase();
  if (id.includes("nether")) return "nether";
  if (id.includes("the_end")) return "the_end";
  if (id.includes("overworld")) return "overworld";
  return "unknown";
}

/**
 * Bangun objek event collector dengan id unik + timestamp.
 */
export function buildEvent(type, player, extra = {}) {
  return {
    id: `${Date.now()}-${++sequence}`,
    type,
    player: getPlayerIdentity(player),
    timestamp: Date.now(),
    ...extra,
  };
}

/**
 * Ambil data XP player (level + progres XP di level saat ini).
 *
 * Tersedia di @minecraft/server 1.8.0+:
 *   - player.level                    → level saat ini
 *   - player.xpEarnedAtCurrentLevel   → XP terkumpul di level ini
 *   - player.totalXpNeededForNextLevel→ total XP yang dibutuhkan ke level berikutnya
 */
export function getPlayerXP(player) {
  if (!player) return null;
  const level = Number(player.level ?? 0);
  const xpCurrent = Number(player.xpEarnedAtCurrentLevel ?? 0);
  const xpNeeded = Number(player.totalXpNeededForNextLevel ?? 0);

  // Progres 0..1 (atau 0 jika XP belum diketahui / level maksimal)
  let progress = 0;
  if (xpNeeded > 0) {
    progress = Math.min(1, Math.max(0, xpCurrent / xpNeeded));
  }

  return {
    level,
    xpProgress: Math.round(progress * 100), // 0..100
    xpCurrent,
    xpNeeded,
  };
}
