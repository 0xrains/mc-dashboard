import { world, system } from "@minecraft/server";
import {
  buildEvent,
  getPlayerIdentity,
  normalizeDimension,
} from "./events.js";
import { initializeTransport, sendEvent } from "./transport.js";

// =====================================================================
// TOMODAKI SERVER Dashboard — Event Collector
// Behavior Pack ini TIDAK mengubah gameplay; hanya event collector.
// =====================================================================

console.log("[TOMODAKI] TOMODAKI event collector dimulai (versi 1.2.0)");
initializeTransport();

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function isPlayer(entity) {
  return entity && entity.typeId === "minecraft:player";
}

// Identitas player di-cache per playerId agar event leave tetap bisa
// dikirim meski entity sudah tidak bisa di-resolve (setelah keluar).
const playerIdentity = new Map();

// playerJoin/playerLeave di @minecraft/server modern menyediakan
// `event.playerId` (string), bukan `event.player`. Resolve via world.getEntity.
function resolvePlayer(event) {
  const playerId = event.playerId ?? event.player?.id;
  return event.player ?? (playerId ? world.getEntity(playerId) : null);
}

function rememberPlayer(player) {
  if (!player) return;
  const key = String(player.id ?? player.xuid ?? "");
  if (key) playerIdentity.set(key, getPlayerIdentity(player));
}

/**
 * Ambil entity yang bertanggung jawab atas kematian.
 * Jika pemicunya proyektil (panah dll.), cari pemiliknya (shooter).
 */
function getKillerEntity(event) {
  const ds = event.damageSource ?? {};
  let killer = ds.damagingEntity ?? event.dieSource ?? null;

  if (killer && killer.getComponent) {
    const projectile = killer.getComponent("minecraft:projectile");
    if (projectile && projectile.owner) {
      killer = projectile.owner;
    }
  }

  return killer;
}

function getDeathInfo(event) {
  const ds = event.damageSource ?? {};
  const causeRaw = ds.cause ?? "unknown";
  const killer = getKillerEntity(event);
  const killerIsPlayer = isPlayer(killer);

  let cause = "unknown";
  if (killerIsPlayer) {
    cause = "player";
  } else if (killer) {
    cause = String(killer.typeId || "").replace("minecraft:", "") || "unknown";
  } else {
    cause = String(causeRaw).toLowerCase() || "unknown";
  }

  return { cause, killer, killerIsPlayer };
}

// ---------------------------------------------------------------------------
// TASK 11 — Player Join
// ---------------------------------------------------------------------------
world.afterEvents.playerJoin.subscribe((event) => {
  const playerId = event.playerId ?? event.player?.id;
  // Defer satu tick agar entity player sudah benar-benar ada di world
  system.run(() => {
    const player = event.player ?? (playerId ? world.getEntity(playerId) : null);
    if (!player) return;
    rememberPlayer(player);
    sendEvent(buildEvent("join", player));
    console.log(`[TOMODAKI] join: ${player.name}`);
  });
});

// ---------------------------------------------------------------------------
// TASK 11 — Player Leave
// ---------------------------------------------------------------------------
world.afterEvents.playerLeave.subscribe((event) => {
  const playerId = event.playerId ?? event.player?.id;
  const player = resolvePlayer(event);
  const ident = player
    ? getPlayerIdentity(player)
    : playerId
      ? playerIdentity.get(String(playerId))
      : null;
  if (!ident) return;
  sendEvent(buildEvent("leave", { id: player?.id ?? playerId, ...ident }));
  console.log(`[TOMODAKI] leave: ${ident.name}`);
});

// ---------------------------------------------------------------------------
// TASK 12 — Spawn / Respawn
// ---------------------------------------------------------------------------
world.afterEvents.playerSpawn.subscribe((event) => {
  const player = event.player;
  const dimension = normalizeDimension(player.dimension.id);

  if (event.initialSpawn === true) {
    const payload = buildEvent("spawn", player, {
      dimension,
      initialSpawn: true,
    });
    sendEvent(payload);
    console.log(`[TOMODAKI] spawn (awal): ${player.name} @ ${dimension}`);
    return;
  }

  const payload = buildEvent("respawn", player, {
    dimension,
    initialSpawn: false,
  });
  sendEvent(payload);
  console.log(`[TOMODAKI] respawn: ${player.name} @ ${dimension}`);
});

// ---------------------------------------------------------------------------
// TASK 13 — Dimension Change
//
// Strategi deteksi: tracking Map + periodic polling + update pada spawn/join.
// Tidak ada event dimension_change langsung di Script API, jadi kita
// bandingkan dimensi saat ini dengan data sebelumnya.
// ---------------------------------------------------------------------------
const playerDimensions = new Map();

function watchDimension(player) {
  const dimension = normalizeDimension(player.dimension.id);
  const key = String(player.id);
  const previous = playerDimensions.get(key) ?? null;

  if (previous !== null && previous !== dimension) {
    const payload = buildEvent("dimension_change", player, {
      fromDimension: previous,
      toDimension: dimension,
    });
    sendEvent(payload);
    console.log(
      `[TOMODAKI] dimension: ${player.name} ${previous} → ${dimension}`,
    );
  }

  playerDimensions.set(key, dimension);
}

// Inisialisasi player yang sudah online saat script dimuat
for (const player of world.getAllPlayers()) {
  playerDimensions.set(String(player.id), normalizeDimension(player.dimension.id));
}

// Update dimensi saat spawn / join
world.afterEvents.playerSpawn.subscribe((event) => {
  if (event.player) watchDimension(event.player);
});
world.afterEvents.playerJoin.subscribe((event) => {
  const player = resolvePlayer(event);
  if (player) watchDimension(player);
});

// Bersihkan saat leave
world.afterEvents.playerLeave.subscribe((event) => {
  const playerId = event.playerId ?? event.player?.id;
  if (playerId) {
    playerDimensions.delete(String(playerId));
    playerIdentity.delete(String(playerId));
  }
});

// Polling berkala sebagai jaring pengaman
system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    watchDimension(player);
  }
}, 40); // 40 ticks ≈ 2 detik

// ---------------------------------------------------------------------------
// TASK 14 & 15 — Death / Player Kill
//
// entityDie di-trigger saat entity mati. Jika deadEntity adalah player:
//   - Kirim event "death" dengan cause & dimension
//   - Jika killer merupakan player lain, sertakan targetPlayer
//   - Backend `handlePlayerDeath` menangani increment death + kill sekaligus
//     (satu transaksi, tidak ada double-count)
// ---------------------------------------------------------------------------
world.afterEvents.entityDie.subscribe((event) => {
  const dead = event.deadEntity;
  if (!isPlayer(dead)) return;

  const { cause, killer, killerIsPlayer } = getDeathInfo(event);

  const payload = buildEvent("death", dead, {
    dimension: normalizeDimension(dead.dimension.id),
    cause,
    targetPlayer: killerIsPlayer ? getPlayerIdentity(killer) : null,
  });
  sendEvent(payload);
  console.log(
    `[TOMODAKI] death: ${dead.name} (${cause}${killerIsPlayer ? " oleh " + killer.name : ""})`,
  );
});

// ---------------------------------------------------------------------------
// TASK 16 — Mob Kill
//
// entityDie untuk makhluk hidup (bukan player) yang dibunuh player.
// Hanya mob yang dihitung — non-mob (item, proyektil, dsb.) disaring via
// komponen `minecraft:health`. Player kill TIDAK dihitung sebagai mob kill.
// ---------------------------------------------------------------------------
world.afterEvents.entityDie.subscribe((event) => {
  const dead = event.deadEntity;

  // Bukan makhluk hidup (item/proyektil/xp) → abaikan
  if (!dead || !dead.hasComponent("minecraft:health")) return;
  // Kematian player ditangani di TASK 14/15 → bukan mob kill
  if (isPlayer(dead)) return;

  const killer = getKillerEntity(event);
  if (!isPlayer(killer)) return; // mob tidak dibunuh player → bukan mob kill

  const mobType = String(dead.typeId || "").replace("minecraft:", "") || "unknown";

  const payload = buildEvent("mob_kill", killer, {
    mobType,
    dimension: normalizeDimension(dead.dimension.id),
  });
  sendEvent(payload);
  console.log(`[TOMODAKI] mob_kill: ${killer.name} killed ${mobType}`);
});
