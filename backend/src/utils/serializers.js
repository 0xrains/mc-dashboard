export function toPublicStats(stats) {
    return {
        playtimeSeconds: stats.playtimeSeconds,
        deaths: stats.deaths,
        playerKills: stats.playerKills,
        mobKills: stats.mobKills,
        joins: stats.joins,
    };
}
export function toPublicPlayerProfile(player) {
    return {
        id: player.id,
        name: player.name,
        xuid: null, // JANGAN expose XUID
        online: player.online,
        currentDimension: player.currentDimension,
        firstJoinedAt: player.firstJoinedAt?.toISOString() ?? null,
        lastSeenAt: player.lastSeenAt?.toISOString() ?? null,
        createdAt: player.createdAt.toISOString(),
        updatedAt: player.updatedAt.toISOString(),
        stats: player.stats ? toPublicStats(player.stats) : undefined,
    };
}
export function toPublicOnlinePlayer(player) {
    return {
        id: player.id,
        name: player.name,
        xuid: null, // JANGAN expose XUID
        dimension: player.currentDimension,
        joinedAt: player.lastSeenAt?.toISOString() ?? null,
    };
}
export function toPlayerHistoryPoint(snapshot) {
    return {
        time: snapshot.createdAt.toISOString(),
        onlinePlayers: snapshot.onlinePlayers,
        maxPlayers: snapshot.maxPlayers,
    };
}
export function toActivityEvent(event) {
    return {
        id: event.id,
        playerId: event.playerId,
        playerName: event.player?.name ?? "Unknown",
        type: event.type,
        dimension: event.dimension ?? null,
        targetPlayerId: event.targetPlayerId,
        targetName: event.targetName,
        mobType: event.mobType,
        cause: event.cause,
        metadata: event.metadata ? JSON.parse(event.metadata) : null,
        createdAt: event.createdAt.toISOString(),
    };
}
//# sourceMappingURL=serializers.js.map