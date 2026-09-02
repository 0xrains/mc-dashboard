import type { ActivityEvent } from "@shared";
import { DIMENSION_LABELS, ITEM_LABELS } from "./constants";

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function dimLabel(dimension: string | null): string {
  if (!dimension) return "Unknown";
  const key = dimension as keyof typeof DIMENSION_LABELS;
  return DIMENSION_LABELS[key] ?? capitalize(dimension);
}

/**
 * Segmen pesan aktivitas untuk rendering kaya:
 * "player" = nama player (di-bold), "action" = teks aktivitas (diberi warna).
 */
export interface ActivitySegment {
  text: string;
  kind: "player" | "action";
}

function player(name: string): ActivitySegment {
  return { text: name, kind: "player" };
}

function action(text: string): ActivitySegment {
  return { text, kind: "action" };
}

/**
 * Format event activity menjadi segmen yang mudah dirender, mis.:
 *   [Steve] [ joined the server]
 *   [Alex] [ was slain by Zombie]
 */
export function formatActivitySegments(
  event: ActivityEvent,
): ActivitySegment[] {
  switch (event.type) {
    case "join":
      return [player(event.playerName), action(" joined the server")];
    case "leave":
      return [player(event.playerName), action(" left the server")];
    case "spawn":
      return [
        player(event.playerName),
        action(` spawned in ${dimLabel(event.dimension)}`),
      ];
    case "respawn":
      return [
        player(event.playerName),
        action(` respawned in ${dimLabel(event.dimension)}`),
      ];
    case "death": {
      const cause = event.cause;
      if (cause && cause !== "unknown" && cause !== "player") {
        return [
          player(event.playerName),
          action(` was slain by ${capitalize(cause)}`),
        ];
      }
      return [player(event.playerName), action(" died")];
    }
    case "player_kill":
      return [
        player(event.playerName),
        action(" killed "),
        player(event.targetName ?? "someone"),
      ];
    case "mob_kill":
      return [
        player(event.playerName),
        action(` killed ${event.mobType ?? "a mob"}`),
      ];
    case "dimension_change":
      return [
        player(event.playerName),
        action(` entered ${dimLabel(event.dimension)}`),
      ];
    case "xp_update": {
      const level = (event.metadata?.level as number | undefined) ?? 0;
      const progress = (event.metadata?.xpProgress as number | undefined) ?? 0;
      return [
        player(event.playerName),
        action(` reached level ${level} (${progress}% XP)`),
      ];
    }
    case "item_collect": {
      const itemKey = event.metadata?.itemStatKey as string | undefined;
      const count = (event.metadata?.count as number | undefined) ?? 0;
      const label = ITEM_LABELS[itemKey ?? ""] ?? itemKey ?? "item";
      return [
        player(event.playerName),
        action(` collected ${count.toLocaleString()} ${label}`),
      ];
    }
    default:
      return [player(event.playerName), action(` ${event.type}`)];
  }
}

/**
 * Format event activity menjadi kalimat yang mudah dibaca, mis.:
 *   "Steve entered The Nether"
 *   "Alex was slain by Zombie"
 *   "Rains joined the server"
 */
export function formatActivityMessage(event: ActivityEvent): string {
  return formatActivitySegments(event)
    .map((s) => s.text)
    .join("");
}