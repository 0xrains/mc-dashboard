# TOMODAKI Event Collector — Behavior Pack

Behavior Pack Minecraft Bedrock (Script API) untuk **TOMODAKI SERVER Dashboard**.

**Fungsi:** mengumpulkan event player (join, leave, spawn, respawn, dst.) dan mengirimnya
ke backend dashboard. **TIDAK mengubah gameplay** — murni event collector.

## Isi Folder

| File | Fungsi |
|---|---|
| `manifest.json` | Manifest Behavior Pack + modul script |
| `scripts/main.js` | Listener event: join, leave, spawn/respawn, dimension change, death, player kill |
| `scripts/events.js` | Helper identitas player (XUID + fallback) & normalisasi dimension |
| `scripts/transport.js` | Transport event ke backend (HTTP atau console bridge) |

## Event yang Ditangkap

| Event | Sumber | Keterangan |
|---|---|---|
| `join` / `leave` | `playerJoin` / `playerLeave` | Sesi player |
| `spawn` / `respawn` | `playerSpawn` (`initialSpawn`) | Dibedakan spawn awal vs respawn |
| `dimension_change` | Tracking + polling dimensi | from/to (overworld/nether/the_end) |
| `death` | `entityDie` | cause (player/mob/damage), dimension |
| `player_kill` | `entityDie` + killer player | via `targetPlayer` pada event death |
| `mob_kill` | `entityDie` + mob dibunuh player | mobType, dimension |
| `xp_update` | Polling XP (60 tick ≈ 3 detik) | level + xpProgress (0-100), hanya dikirim saat berubah |
| `item_collect` | `entityItemPickup` (event-driven) | itemType, itemStatKey, count — akurat 100%, tanpa double-count |

## Statistik yang Dikumpulkan (Fitur Baru)

- **XP Player** — `xp_update` mengirim `level` dan `xpProgress` (persen menuju level
  berikutnya). Polling berkala; hanya dikirim jika nilai berubah (hemat bandwidth
  console bridge).
- **Item yang Pernah Didapat** — `item_collect` melacak total kumulatif dari:
  `minecraft:iron_ingot`, `minecraft:gold_ingot`, `minecraft:diamond`,
  `minecraft:emerald`.
  > Memakai event **`world.afterEvents.entityItemPickup`** + **`entityItemDrop`**
  > (membutuhkan `@minecraft/server` **2.9.0**+ — Minecraft Bedrock 1.21+).
  > - Setiap pickup item terlacak langsung terdeteksi (event-driven, akurat).
  > - **Anti double-count (Credit/Debit Pool)**: ketika player membuang item ke
  >   dunia, jumlahnya dicatat sebagai "kredit" pool. Saat player memungut
  >   kembali, jumlah yang masih tercakup pool **tidak** dihitung ulang —
  >   hanya yang benar-benar baru yang dicatat.
  >   Contoh: dapat 4 + 11 iron_ingot → tercatat 15. Lalu buang 15 & ambil lagi
  >   → **tidak** bertambah (tetap 15, bukan 30).
  > - Pool di-persist ke dynamic property (bertahan saat restart) dan punya TTL
  >   10 menit untuk mencegah undercount jangka panjang.

## Persyaratan API

- Pack ini membutuhkan `@minecraft/server` **2.9.0** (`min_engine_version` 1.21+).
  Diuji pada server **Minecraft Bedrock 1.26.45**.
- Upgrade dari versi 1.x ke 2.x memerlukan `manifest.json` dependency baru
  (sudah diperbarui di pack ini).
- **Early execution**: API native seperti `world.getAllPlayers()` **tidak boleh
  dipanggil di top-level modul** (early execution). Semua inisialisasi player
  yang sudah online di-defer ke tick pertama via `system.run(...)`. Event
  subscription & `system.runInterval` tetap aman dipanggil di top-level.

## Role Player

- Backend menyimpan `role` per player (default `Member`). Nilai yang dikenal:
  `Member`, `VIP`, `Mod`, `Admin`, `Owner`. Role ditampilkan sebagai badge di
  dashboard dan di-set manual di backend (belum ada endpoint admin).

## Identitas Player (Strategi Fallback)

- Prioritas: `player.xuid` → `player.id` (di BDS sering = XUID / unique id) → `null`.
- Jika XUID tidak tersedia, backend memakai `name` sebagai fallback identity.
- Nama tidak dijadikan satu-satunya primary key selama identifier stabil tersedia.

## Transport Event (TASK 18)

Behavior Pack mengirim event ke backend melalui dua mekanisme:

### 1. HTTP POST (via `@minecraft/server-net`)

**Endpoint:** `BACKEND_URL` di `scripts/transport.js` (default `http://localhost:3001/api/minecraft/events`)

**Autentikasi:** Header `X-Event-Secret` — nilainya harus sama dengan `MINECRAFT_EVENT_SECRET` di `.env` backend.

> **Penting — URL harus bisa dijangkau dari server BDS.**
> - API di mesin yang sama dengan BDS → `http://localhost:3001/api/minecraft/events`
> - API di mesin terpisah (PC lokal / VPS lain) → pakai IP publik / domain / tunnel:
>   - Development via **ngrok** (API lokal): `https://xxxx.ngrok-free.app/api/minecraft/events`
>   - Production: `https://api.rains.my.id/api/minecraft/events`

**Cara aktivasi:**
1. Set `MINECRAFT_EVENT_SECRET` di `.env` backend (backend restart).
2. Set `BACKEND_SECRET` di `scripts/transport.js` dengan nilai yang sama.
3. Pastikan `BACKEND_URL` di `scripts/transport.js` reachable dari server BDS.
4. Pastikan BDS mengizinkan `@minecraft/server-net` (aktifkan di konfigurasi server).
5. Jika HTTP tersedia, log startup: `[TOMODAKI] Transport HTTP tersedia (@minecraft/server-net)`.

### 2. Console JSON Bridge (fallback, paling stabil)

Jika `@minecraft/server-net` tidak tersedia atau HTTP gagal, event dikeluarkan sebagai satu baris JSON di console BDS dengan prefix `TOMODAKI_EVENT`.

Format: `TOMODAKI_EVENT {"id":"...","type":"join","player":{...},...}`

**Cara konsumsi:** Companion process / backend dapat membaca stdout BDS dan mem-parsing baris berprefix `TOMODAKI_EVENT`.

### Alur Data

```
Minecraft BDS (Behavior Pack)
        │
        ├─ HTTP (best-effort) → POST /api/minecraft/events
        │                          │
        │                          v
        │                     Backend Node.js
        │                          │
        │                          v
        │                     SQLite + Prisma
        │                          │
        │                          v
        │                     Socket.IO broadcast
        │                          │
        │                          v
        │                     React Frontend
        │
        └─ Console JSON (fallback) → companion process

## Cara Install ke Bedrock Dedicated Server (BDS)

1. **Siapkan pack** — folder `minecraft/behavior-pack/` ini (dengan `manifest.json`).

2. **Salin ke folder server BDS** — letakkan di salah satu lokasi:
   - `worlds/<nama-world>/behavior_packs/<nama-pack>/`, **atau**
   - `behavior_packs/<nama-pack>/` (untuk world-level pack).

3. **Daftarkan di world** — buka file
   `worlds/<nama-world>/world_behavior_packs.json` dan tambahkan:
   ```json
   [
     {
       "pack_id": "2f4a8c10-5d3b-4b6e-9f2a-7c1d8e9b0a3f",
       "version": [1, 0, 0]
     }
   ]
   ```
   > `pack_id` harus sama dengan `uuid` pada `header` di `manifest.json`.

4. **Aktifkan di server.properties** (jika diperlukan):
   ```
   behavior-pack-folders=behavior_packs
   ```

5. **Jalankan server** — buka console BDS. Cek muncul log startup:
   ```
   [TOMODAKI] TOMODAKI event collector dimulai (versi 1.0.0)
   ```
   Jika HTTP transport aktif, akan tampil:
   ```
   [TOMODAKI] Transport HTTP tersedia (@minecraft/server-net)
   ```
   Jika tidak, muncul notifikasi fallback console bridge.

6. **Aktifkan HTTP (opsional)** — untuk transport HTTP, pastikan BDS mengizinkan
   `@minecraft/server-net` (aktifkan di konfigurasi server bila tersedia).

## Verifikasi

- Saat player join/leave/spawn, console BDS mencetak log `[TOMODAKI] join: <nama>` dsb.
- Jika HTTP aktif, event dikirim ke backend dan tersimpan di database.
- Jika hanya console bridge, event muncul sebagai `TOMODAKI_EVENT {...}` di console
  (dibaca oleh companion process).
