import type { MinecraftDimension, PlayerEventType } from "@tomodaki/shared";

/** Label dimensi yang ditampilkan ke user. */
export const DIMENSION_LABELS: Record<MinecraftDimension, string> = {
  overworld: "Overworld",
  nether: "Nether",
  the_end: "The End",
  unknown: "Unknown",
};

export interface EventMeta {
  label: string;
  icon: string;
}

/** Metadata per tipe event (icon + kata kerja). */
export const EVENT_META: Record<PlayerEventType, EventMeta> = {
  join: { label: "joined the server", icon: "🎮" },
  leave: { label: "left the server", icon: "🚪" },
  spawn: { label: "spawned", icon: "🌱" },
  respawn: { label: "respawned", icon: "✨" },
  death: { label: "died", icon: "💀" },
  player_kill: { label: "killed", icon: "⚔️" },
  mob_kill: { label: "killed a", icon: "🪓" },
  dimension_change: { label: "entered", icon: "🌀" },
};