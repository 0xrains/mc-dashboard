# Plan: Filter xp_update — Hanya Level-Up + Inisialisasi Saat Spawn/Join

## Alur saat ini

`watchXP` di `minecraft/behavior-pack/scripts/main.js:589-615` mengirim event `xp_update` setiap kali `level:xpProgress` berubah (polling 3 detik, throttle). Ini menghasilkan banyak event yang memenuhi activity feed tanpa menambah informasi berarti.

## Keputusan Desain

1. **Filter di behavior pack** (main.js) — ubah signature `watchXP` dari `"level:xpProgress"` menjadi `"level"` saja. Event hanya terkirim saat level naik.
2. **Inisialisasi xpProgress di DB** saat spawn awal + join: kirim satu `xp_update` di momen tersebut agar progress bar XP di `PlayerProfilePage` tidak beku di nilai lama.
3. Respawn tidak dikirimkan (tidak mengubah level, menghindari spam feed).
4. Tidak ada perubahan backend/frontend — event `xp_update` yang masuk backend sudah diproses normal (updateXP + createPlayerEvent + broadcast).

## Perubahan

### `minecraft/behavior-pack/scripts/main.js` (4 titik)

**1. Signature watchXP — level-only (line 596-597)**
```js
const signature = `${xp.level}`;
```

**2. Init cache saat startup (line 619-623)**
```js
if (xp) playerXP.set(String(player.id), `${xp.level}`);
```

**3. Kirim xp_update saat initialSpawn (dalam handler `playerSpawn`, setelah spawn event, ~line 128)**
```js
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
```

**4. Kirim xp_update saat join (dalam handler `playerJoin`, setelah join event, ~line 89-91)**
```js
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

  // ... inventory snapshot (tidak berubah) ...
});
```

## Perilaku akhir

| Skenario | Event activity | Feed tampil |
|---|---|---|
| Player spawn pertama (level 1, 22% XP) | `xp_update` terkirim | "Oxrains reached level 1 (22% XP)" |
| XP naik dalam level 1 (33% → 45% → ...) | **TIDAK** terkirim | — |
| Naik level 2 (12% XP akhir) | `xp_update` terkirim | "Oxrains reached level 2 (12% XP)" |
| Player rejoin (level 2, 5% XP) | `xp_update` terkirim | "Oxrains reached level 2 (5% XP)" |
| Player mati & respawn | **TIDAK** terkirim (tidak mengubah level) | — |

Statistik player (`PlayerStats.level`, `xpProgress`) tetap ter-update di setiap event `xp_update` yang masuk (spawn/join/level-up). Progress bar XP di profil player akan menunjukkan nilai saat terakhir level-up/spawn/join.

## Out of Scope
- Tidak ada perubahan backend (collectorService, composite, statsService).
- Tidak ada perubahan frontend (RecentActivity, ActivityPage, PlayerProfilePage).
- Tidak ada perubahan companion.

## Validasi
1. Behavior pack: validasi sintaks dengan `tsc` atau uji coba di server Minecraft BDS.
2. Backend & frontend: `npm run build` di frontend (tidak ada perubahan, tetap lulus).
3. Logika: simulasi skenario di atas — pastikan `watchXP` tidak mengirim saat level sama, spawn/join mengirim, dan cache playerXP konsisten.

## Risiko
- Jika behavior pack tidak di-deploy (masih versi lama), activity feed tetap penuh dengan xp_update — tidak ada regresi, hanya tidak ada pengurangan.
- Catatan deploy: behavior pack harus di-upload ulang ke server Minecraft (Pterodactyl → file manager / unzip). Restart server atau reload behavior pack.