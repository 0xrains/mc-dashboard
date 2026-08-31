// =====================================================================
// TOMODAKI Event Collector — helper untuk membangun & menormalisasi event
// =====================================================================

let sequence = 0;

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
