export function toPublicStats(stats) {
    return {
        playtimeSeconds: stats.playtimeSeconds,
        deaths: stats.deaths,
        playerKills: stats.playerKills,
        mobKills: stats.mobKills,
        joins: stats.joins,
        level: stats.level ?? 0,
        xpProgress: stats.xpProgress ?? 0,
        ironIngot: stats.ironIngot ?? 0,
        goldIngot: stats.goldIngot ?? 0,
        diamond: stats.diamond ?? 0,
        emerald: stats.emerald ?? 0,
    };
}
export function toPublicPlayerProfile(player) {
    return {
        id: player.id,
        name: player.name,
        xuid: null, // JANGAN expose XUID
        role: player.role ?? "Member",
        avatarUuid: player.avatarUuid ?? null,
        online: player.online,
        currentDimension: player.currentDimension,
        firstJoinedAt: player.firstJoinedAt?.toISOString() ?? null,
        lastSeenAt: player.lastSeenAt?.toISOString() ?? null,
        createdAt: player.createdAt.toISOString(),
        updatedAt: player.updatedAt.toISOString(),
        stats: player.stats ? toPublicStats(player.stats) : undefined,
        sessionStartedAt: player.sessions?.[0]?.joinedAt?.toISOString() ?? null,
    };
}
export function toPublicOnlinePlayer(player) {
    return {
        id: player.id,
        name: player.name,
        role: player.role ?? "Member",
        avatarUuid: player.avatarUuid ?? null,
        xuid: null, // JANGAN expose XUID
        dimension: player.currentDimension,
        joinedAt: player.lastSeenAt?.toISOString() ?? null,
        sessionStartedAt: player.sessionStartedAt ?? null,
        playtimeSeconds: player.stats?.playtimeSeconds ?? 0,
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
        avatarUuid: event.player?.avatarUuid ?? null,
        type: event.type,
        dimension: event.dimension,
        cause: event.cause,
        targetName: event.targetName,
        mobType: event.mobType,
        metadata: event.metadata ? JSON.parse(event.metadata) : null,
        createdAt: event.createdAt.toISOString(),
    };
}
//# sourceMappingURL=serializers.js.map