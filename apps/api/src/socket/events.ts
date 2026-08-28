import type {
  MinecraftDimension,
  OnlinePlayer,
  PlayerEvent,
  ServerResources,
  ServerStatus,
} from "@tomodaki/shared";

/** Daftar event realtime yang didukung. */
export const SOCKET_EVENTS = [
  "server:status",
  "server:resources",
  "player:join",
  "player:leave",
  "player:event",
  "player:dimension",
  "players:update",
] as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[number];

// ---------------------------------------------------------------------------
// Payload khusus event
// ---------------------------------------------------------------------------

export interface PlayerLeavePayload {
  id: string;
  name: string;
}

export interface PlayerDimensionPayload {
  id: string;
  name: string;
  dimension: MinecraftDimension;
}

/** Mapping tiap event → tipe payload-nya. */
export interface SocketEventPayloadMap {
  "server:status": ServerStatus;
  "server:resources": ServerResources;
  "player:join": OnlinePlayer;
  "player:leave": PlayerLeavePayload;
  "player:event": PlayerEvent;
  "player:dimension": PlayerDimensionPayload;
  "players:update": OnlinePlayer[];
}

export type SocketEventPayload<E extends SocketEventName> =
  SocketEventPayloadMap[E];