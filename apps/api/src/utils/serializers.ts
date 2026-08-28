import type {
  ActivityEvent,
  MinecraftDimension,
  OnlinePlayer,
  PlayerEventType,
  PlayerHistoryPoint,
  PlayerProfile,
  PlayerStats,
} from "@tomodaki/shared";

// ---------------------------------------------------------------------------
// Serializers — memastikan public API TIDAK mengekspos informasi sensitif
// (XUID, koordinat, dsb.). XUID sengaja di-null pada output publik.
// ---------------------------------------------------------------------------

interface StatsRow {
  playtimeSeconds: number;
  deaths: number;
  playerKills: number;
  mobKills: number;
  joins: number;
}

interface PlayerRow {
  id: string;
  name: string;
  online: boolean;
  currentDimension: string;
  firstJoinedAt: Date | null;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  stats?: StatsRow | null;
}

export function toPublicStats(stats: StatsRow): PlayerStats {
  return {
    playtimeSeconds: stats.playtimeSeconds,
    deaths: stats.deaths,
    playerKills: stats.playerKills,
    mobKills: stats.mobKills,
    joins: stats.joins,
  };
}

export function toPublicPlayerProfile(player: PlayerRow): PlayerProfile {
  return {
    id: player.id,
    name: player.name,
    xuid: null, // JANGAN expose XUID
    online: player.online,
    currentDimension: player.currentDimension as MinecraftDimension,
    firstJoinedAt: player.firstJoinedAt?.toISOString() ?? null,
    lastSeenAt: player.lastSeenAt?.toISOString() ?? null,
    createdAt: player.createdAt.toISOString(),
    updatedAt: player.updatedAt.toISOString(),
    stats: player.stats ? toPublicStats(player.stats) : undefined,
  };
}

export function toPublicOnlinePlayer(player: {
  id: string;
  name: string;
  currentDimension: string;
  lastSeenAt: Date | null;
}): OnlinePlayer {
  return {
    id: player.id,
    name: player.name,
    xuid: null, // JANGAN expose XUID
    dimension: player.currentDimension as MinecraftDimension,
    joinedAt: player.lastSeenAt?.toISOString() ?? null,
  };
}

export function toPlayerHistoryPoint(snapshot: {
  createdAt: Date;
  onlinePlayers: number;
  maxPlayers: number;
}): PlayerHistoryPoint {
  return {
    time: snapshot.createdAt.toISOString(),
    onlinePlayers: snapshot.onlinePlayers,
    maxPlayers: snapshot.maxPlayers,
  };
}

export function toActivityEvent(event: {
  id: string;
  playerId: string;
  type: string;
  dimension: string | null;
  targetPlayerId: string | null;
  targetName: string | null;
  mobType: string | null;
  cause: string | null;
  metadata: string | null;
  createdAt: Date;
  player?: { name: string } | null;
}): ActivityEvent {
  return {
    id: event.id,
    playerId: event.playerId,
    playerName: event.player?.name ?? "Unknown",
    type: event.type as PlayerEventType,
    dimension: (event.dimension as MinecraftDimension | null) ?? null,
    targetPlayerId: event.targetPlayerId,
    targetName: event.targetName,
    mobType: event.mobType,
    cause: event.cause,
    metadata: event.metadata ? JSON.parse(event.metadata) : null,
    createdAt: event.createdAt.toISOString(),
  };
}