import { world, system } from "@minecraft/server";
import {
  buildEvent,
  getPlayerIdentity,
  getPlayerXP,
  normalizeDimension,
  TRACKED_ITEMS,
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

    // Inisialisasi xpProgress di DB saat join (player yang rejoin)
    const xp = getPlayerXP(player);
    if (xp) {
      playerXP.set(String(player.id), `${xp.level}`);
      const xpPayload = buildEvent("xp_update", player, {
        level: xp.level,
        xpProgress: xp.xpProgress,
      });
      sendEvent(xpPayload);
    }

    // Inisialisasi snapshot inventory — item yang sudah dibawa player saat
    // join (dari sesi/sebelumnya) TIDAK boleh dihitung sebagai item baru.
    const key = playerPoolKey(player);
    if (key) inventorySnapshots[key] = getTrackedInventoryCounts(player);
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

    // Inisialisasi xpProgress di DB saat pertama kali spawn
    const xp = getPlayerXP(player);
    if (xp) {
      playerXP.set(String(player.id), `${xp.level}`);
      const xpPayload = buildEvent("xp_update", player, {
        level: xp.level,
        xpProgress: xp.xpProgress,
      });
      sendEvent(xpPayload);
    }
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
// NOTE: getAllPlayers() tidak bisa dipanggil pada early execution — defer ke tick pertama.
system.run(() => {
  for (const player of world.getAllPlayers()) {
    playerDimensions.set(String(player.id), normalizeDimension(player.dimension.id));
  }
});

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

// ---------------------------------------------------------------------------
// TASK NEW — Item Collect (item yang pernah didapat) — hybrid polling + pool
//
// MASALAH 1: entityItemPickup hanya ter-trigger saat player memungut ITEM
//            ENTITY dari tanah. Item dari FURNACE/CHEST/CRAFTING TIDAK memicu
//            event ini → iron_ingot/gold_ingot (yang didapat dari furnace)
//            tidak akan pernah tercatat.
// MASALAH 2: saat player membuang item lalu memungutnya lagi (re-pick), item
//            yang sama dihitung ulang (double-count).
//
// SOLUSI HYBRID:
//   - entityItemDrop     → kredit ke pool (item yang benar-benar dibuang).
//   - entityItemPickup   → catat item baru real-time (dikurangi pool utk
//                          re-pick own drop) + tandai ke pendingPickup agar
//                          polling tidak double-count.
//   - pollInventory      → recorder utama utk sumber NON-ground (furnace/
//                          chest/crafting): bandingkan snapshot inventory,
//                          kurangi pendingPickup (sudah dicatat pickup), lalu
//                          konsumsi pool & catat sisanya.
//
// Pool di-persist ke world dynamic property (bertahan saat restart) dan
// memiliki TTL untuk mencegah undercount jangka panjang.
// ---------------------------------------------------------------------------
const DROP_POOL_TTL_MS = 10 * 60 * 1000; // item drop "aktif" selama 10 menit
const DROP_POOL_KEY = "tomodaki_drop_pool";

// dropPool: { [playerKey]: { [itemKey]: { amount, expiresAt } } }
const dropPool = {};

// pendingPickup: { [playerKey]: { [itemKey]: amount } }
// Melacak jumlah item yang sudah dicatat oleh entityItemPickup sejak polling
// terakhir, agar polling tidak double-count untuk item dari ground.
const pendingPickup = {};

// inventorySnapshots: { [playerKey]: { [itemKey]: count } }
// Jumlah item terlacak di inventory player pada polling terakhir (sebelumnya).
const inventorySnapshots = {};

/** Identitas stabil player untuk key pool (XUID > id). */
function playerPoolKey(player) {
  if (!player) return "";
  return String(player.xuid ?? player.id ?? "");
}

/** Tambahkan item yang dibuang player ke pool (kredit). */
function addToPool(playerKey, itemKey, amount) {
  if (!playerKey || amount <= 0) return;
  const now = Date.now();
  const expiresAt = now + DROP_POOL_TTL_MS;
  const playerPool = dropPool[playerKey] ?? (dropPool[playerKey] = {});
  const entry = playerPool[itemKey];
  if (entry && entry.expiresAt > now) {
    entry.amount += amount;
    entry.expiresAt = expiresAt;
  } else {
    playerPool[itemKey] = { amount, expiresAt };
  }
}

/**
 * Kurangi jumlah yang dipungut dari pool. Return jumlah "net" yang benar-benar
 * baru (sisa setelah item lama / punya sendiri dikurangkan).
 */
function consumeFromPool(playerKey, itemKey, amount) {
  const playerPool = dropPool[playerKey];
  if (!playerPool) return amount;
  const entry = playerPool[itemKey];
  if (!entry || entry.expiresAt <= Date.now()) return amount;
  const netNew = Math.max(0, amount - entry.amount);
  entry.amount -= Math.min(entry.amount, amount);
  if (entry.amount <= 0) delete playerPool[itemKey];
  return netNew;
}

/** Bersihkan pool yang kedaluwarsa. */
function expireDropPool() {
  const now = Date.now();
  for (const playerKey of Object.keys(dropPool)) {
    const playerPool = dropPool[playerKey];
    for (const itemKey of Object.keys(playerPool)) {
      if (playerPool[itemKey].expiresAt <= now) delete playerPool[itemKey];
    }
    if (Object.keys(playerPool).length === 0) delete dropPool[playerKey];
  }
}

/** Simpan pool ke world dynamic property (persist saat restart). */
function saveDropPool() {
  try {
    world.setDynamicProperty(DROP_POOL_KEY, JSON.stringify(dropPool));
  } catch (error) {
    // dynamic property tidak tersedia / penuh — pool tetap bekerja in-memory.
  }
}

/** Muat pool dari world dynamic property (dipanggil di tick pertama). */
function loadDropPool() {
  try {
    const raw = world.getDynamicProperty(DROP_POOL_KEY);
    if (typeof raw !== "string" || !raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;
    const now = Date.now();
    for (const playerKey of Object.keys(parsed)) {
      const items = parsed[playerKey];
      if (!items || typeof items !== "object") continue;
      const valid = {};
      for (const itemKey of Object.keys(items)) {
        const e = items[itemKey];
        if (
          e && typeof e.amount === "number" &&
          typeof e.expiresAt === "number" && e.expiresAt > now
        ) {
          valid[itemKey] = { amount: e.amount, expiresAt: e.expiresAt };
        }
      }
      if (Object.keys(valid).length > 0) dropPool[playerKey] = valid;
    }
  } catch (error) {
    // data rusak / tidak bisa di-parse — mulai dari pool kosong.
  }
}

// Bersihkan pool kedaluwarsa berkala (30 detik)
system.runInterval(() => expireDropPool(), 600);

// Muat pool tersimpan di tick pertama (getAllPlayers juga di-defer ke sini)
system.run(() => loadDropPool());

// ---------------------------------------------------------------------------
// Handler: catat item yang dibuang player → kredit ke pool
// ---------------------------------------------------------------------------
world.afterEvents.entityItemDrop.subscribe((event) => {
  try {
    const player = event.entity;
    if (!player || player.typeId !== "minecraft:player") return;
    const playerKey = playerPoolKey(player);
    if (!playerKey) return;

    // event.items adalah Entity[] (entity item) — baca ItemStack via komponen
    // "minecraft:item". Native array bisa non-iterable → index loop.
    const raw = event.items;
    if (!raw) return;
    const entities = Array.isArray(raw) ? Array.from(raw) : [raw];
    for (let i = 0; i < entities.length; i++) {
      const entityItem = entities[i];
      if (!entityItem || typeof entityItem.getComponent !== "function") continue;
      const comp = entityItem.getComponent("minecraft:item");
      const itemStack = comp?.itemStack;
      if (!itemStack || !TRACKED_ITEMS.includes(itemStack.typeId)) continue;
      addToPool(
        playerKey,
        itemStack.typeId.replace("minecraft:", ""),
        itemStack.amount ?? 1,
      );
    }
    saveDropPool();
  } catch (error) {
    console.error(`[TOMODAKI] entityItemDrop handler error: ${String(error)}`);
  }
});
// ---------------------------------------------------------------------------
// Handler: track pickup item → kurangi dari pool dulu, hanya yang baru dicatat
// ---------------------------------------------------------------------------
world.afterEvents.entityItemPickup.subscribe((event) => {
  try {
    const player = event.entity;
    if (!player || player.typeId !== "minecraft:player") return;
    const playerKey = playerPoolKey(player);

    const raw = event.items;
    if (!raw) return;
    const items = toItemArray(raw);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || !TRACKED_ITEMS.includes(item.typeId)) continue;
      const itemKey = item.typeId.replace("minecraft:", "");
      const picked = item.amount ?? 1;

      // Catat item baru real-time (dikurangi pool utk re-pick own drop)
      const netNew = playerKey
        ? consumeFromPool(playerKey, itemKey, picked)
        : picked;
      if (netNew > 0) sendItemCollectEvent(player, item, netNew);

      // Tandai HANYA yang benar-benar dicatat (netNew) agar polling tidak
      // double-count. Re-pick own drop (netNew=0) TIDAK masuk pendingPickup
      // karena tidak menambah inventory bersih.
      if (playerKey && netNew > 0) {
        const pMap = pendingPickup[playerKey] ?? (pendingPickup[playerKey] = {});
        pMap[itemKey] = (pMap[itemKey] ?? 0) + netNew;
      }
    }
    if (playerKey) saveDropPool();
  } catch (error) {
    console.error(`[TOMODAKI] entityItemPickup handler error: ${String(error)}`);
  }
});

/**
 * Normalisasi `event.items` ke array ItemStack yang aman untuk di-iterasi.
 * Runtime mengembalikan native array (isArray=true, length=N) tapi TIDAK
 * memiliki Symbol.iterator — sehingga for...of gagal. Copy via Array.from()
 * menghasilkan array JS murni yang bisa di-iterasi.
 */
function toItemArray(raw) {
  if (!raw || typeof raw !== "object") return [];

  // Native array — copy dulu, karena native array Minecraft TIDAK
  // memiliki Symbol.iterator (for...of akan throw "value is not iterable").
  if (Array.isArray(raw)) return Array.from(raw);

  // Array-like: punya length + index numerik (bukan array sungguhan)
  if (typeof raw.length === "number" && raw.length >= 0) {
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const entry = raw[i];
      if (entry != null && entry.typeId) out.push(entry);
    }
    if (out.length > 0) return out;
  }

  // Single ItemStack
  if (raw.typeId) return [raw];

  return [];
}

/** Helper: kirim event item_collect untuk satu ItemStack. */
function sendItemCollectEvent(player, item, countOverride) {
  const itemKey = item.typeId.replace("minecraft:", "");
  const count = countOverride ?? item.amount ?? 1;
  const payload = buildEvent("item_collect", player, {
    itemType: item.typeId,
    itemStatKey: itemKey,
    count,
    dimension: normalizeDimension(player.dimension.id),
  });
  sendEvent(payload);
  console.log(
    `[TOMODAKI] item_collect: ${player.name} +${count} ${item.typeId}`,
  );
}
/**
 * Baca jumlah item terlacak yang sedang dibawa player (dari inventory).
 * Return { iron_ingot: N, gold_ingot: N, diamond: N, emerald: N }.
 */
function getTrackedInventoryCounts(player) {
  const counts = { iron_ingot: 0, gold_ingot: 0, diamond: 0, emerald: 0 };
  try {
    const inv = player?.getComponent("minecraft:inventory");
    const container = inv?.container;
    if (!container) return counts;
    for (let i = 0; i < container.size; i++) {
      const stack = container.getItem(i);
      if (!stack || !stack.typeId) continue;
      if (!TRACKED_ITEMS.includes(stack.typeId)) continue;
      const key = stack.typeId.replace("minecraft:", "");
      counts[key] = (counts[key] ?? 0) + (stack.amount ?? 1);
    }
  } catch (error) {
    // inventory tidak tersedia — return hitungan yang sudah ada
  }
  return counts;
}

/**
 * Polling inventory player: bandingkan snapshot, kurangi pendingPickup
 * (sudah dicatat entityItemPickup), konsumsi pool, catat item baru.
 */
function pollInventory(player) {
  const playerKey = playerPoolKey(player);
  if (!playerKey) return;

  const current = getTrackedInventoryCounts(player);
  const previous = inventorySnapshots[playerKey] ?? {};
  const pPickup = pendingPickup[playerKey] ?? {};

  for (const itemKey of ["iron_ingot", "gold_ingot", "diamond", "emerald"]) {
    const cur = current[itemKey] ?? 0;
    const prev = previous[itemKey] ?? 0;
    const delta = cur - prev;
    if (delta <= 0) continue;

    // Kurangi jumlah yang sudah dicatat oleh entityItemPickup (ground pickup)
    const groundHandled = pPickup[itemKey] ?? 0;
    const nonGroundDelta = Math.max(0, delta - groundHandled);
    if (nonGroundDelta <= 0) continue;

    // Konsumsi pool (item yang di-drop sendiri lalu diambil) — fungsi sudah
    // mengembalikan jumlah NET yang benar-benar baru.
    const netNew = consumeFromPool(playerKey, itemKey, nonGroundDelta);
    if (netNew > 0) {
      const payload = buildEvent("item_collect", player, {
        itemType: `minecraft:${itemKey}`,
        itemStatKey: itemKey,
        count: netNew,
        dimension: normalizeDimension(player.dimension.id),
      });
      sendEvent(payload);
      console.log(
        `[TOMODAKI] item_collect: ${player.name} +${netNew} ${itemKey}`,
      );
    }
  }

  // Update snapshot & reset pendingPickup untuk siklus berikutnya
  inventorySnapshots[playerKey] = current;
  delete pendingPickup[playerKey];
  saveDropPool();
}

// Polling inventory berkala (20 tick ≈ 1 detik) — tangkap item dari furnace/chest
system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    pollInventory(player);
  }
}, 140);

// Inisialisasi snapshot player online di tick pertama
system.run(() => {
  for (const player of world.getAllPlayers()) {
    inventorySnapshots[playerPoolKey(player)] = getTrackedInventoryCounts(player);
  }
});

// ---------------------------------------------------------------------------
// TASK NEW — XP Update (level + progres XP)
//
// XP tidak punya event khusus di Script API. Karena itu kita lakukan polling
// periodik (setiap 60 tick ≈ 3 detik) dan hanya mengirim event `xp_update`
// jika level/progres berubah (menghemat bandwidth console bridge).
// ---------------------------------------------------------------------------
const playerXP = new Map(); // playerId → "level:xpProgress"

function watchXP(player) {
  const xp = getPlayerXP(player);
  if (!xp) return;

  const key = String(player.id);
  const signature = `${xp.level}`;
  if (playerXP.get(key) === signature) return; // tidak berubah

  playerXP.set(key, signature);
  const payload = buildEvent("xp_update", player, {
    level: xp.level,
    xpProgress: xp.xpProgress,
  });
  sendEvent(payload);
  console.log(
    `[TOMODAKI] xp_update: ${player.name} level ${xp.level} (${xp.xpProgress}%)`,
  );
}

// Polling XP berkala sebagai jaring pengaman (3 detik)
system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    watchXP(player);
  }
}, 60);

// Inisialisasi player yang sudah online saat script dimuat
// NOTE: getAllPlayers() tidak bisa dipanggil pada early execution — defer ke tick pertama.
system.run(() => {
  for (const player of world.getAllPlayers()) {
    const xp = getPlayerXP(player);
    if (xp) playerXP.set(String(player.id), `${xp.level}`);
  }
});

// Bersihkan cache saat leave
world.afterEvents.playerLeave.subscribe((event) => {
  const playerId = event.playerId ?? event.player?.id;
  if (playerId) {
    playerDimensions.delete(String(playerId));
    playerIdentity.delete(String(playerId));
    playerXP.delete(String(playerId));
  }
});

// ---------------------------------------------------------------------------
// TASK NEW — World Day (world.getDay())
//
// world.getDay() mengembalikan jumlah hari in-game (0-based). Tidak ada event
// khusus untuk pergantian hari, jadi lakukan polling berkala dan hanya kirim
// event `world_day` saat nilainya berubah (hemat bandwidth console bridge).
// ---------------------------------------------------------------------------
let worldDaySequence = 0;
let lastWorldDay = null;

function watchWorldDay() {
  const day = world.getDay();
  if (day === lastWorldDay) return;
  lastWorldDay = day;
  const payload = {
    id: `${Date.now()}-${++worldDaySequence}`,
    type: "world_day",
    day,
    timestamp: Date.now(),
  };
  sendEvent(payload);
  console.log(`[TOMODAKI] world_day: ${day}`);
}

// Kirim sekali di tick pertama agar backend segera mendapat nilai awal
system.run(() => watchWorldDay());

// Polling berkala sebagai jaring pengaman (~5 detik)
system.runInterval(() => {
  watchWorldDay();
}, 100);
