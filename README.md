# TOMODAKI SERVER Dashboard

Dashboard manajemen **real-time** untuk **TOMODAKI SERVER** — Minecraft Bedrock Survival Server.

Menggabungkan **backend API** (Node.js + Express + Socket.IO), **frontend** (React + Vite),
dan **event collector** (Behavior Pack + Companion log bridge) dalam satu monorepo, siap
dipakai pada arsitektur **split-VPS**: dashboard di satu server, Minecraft di server lain.

![Node](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socket.io)

---

## Daftar Isi

- [Fitur](#fitur)
- [Arsitektur](#arsitektur)
- [Struktur Project](#struktur-project)
- [Tech Stack](#tech-stack)
- [Prasyarat](#prasyarat)
- [Menjalankan Secara Lokal](#menjalankan-secara-lokal)
- [Konfigurasi](#konfigurasi)
- [Database](#database)
- [API Reference](#api-reference)
- [Frontend](#frontend)
- [Testing](#testing)
- [Integrasi Minecraft](#integrasi-minecraft)
  - [Behavior Pack](#1-behavior-pack)
  - [Companion](#2-companion)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)

---

## Fitur

**Server & Monitoring**
- Status Minecraft Bedrock (online/offline, versi, player, ping) via RakNet ping.
- Resource server (CPU, RAM, Disk, uptime, network) dari **Pterodactyl** API.
- Histori & ringkasan jumlah player (grafik 24 jam / 7 hari).
- Konfigurasi server (gamemode, difficulty, allow-cheats, world day) tetap tersimpan meskipun server offline atau backend restart.

**Player & Statistik**
- Profil player, sesi (join/leave), playtime, dimensi, dan role.
- Statistik kumulatif: playtime, deaths, playerKills, mobKills, joins, level/XP, dan total item (iron/gold ingot, diamond, emerald).
- 10 jenis leaderboard (whitelist metrik aman).
- Sistem avatar (mc-heads.net) — konsisten di semua halaman.

**Activity & Realtime**
- Timeline aktivitas player dengan **cursor pagination** + filter (tipe, player, rentang waktu).
- Update real-time via **Socket.IO** (join/leave/event/dimensi/status/resource).

**Keandalan & Keamanan**
- Deduplikasi event collector (`ProcessedEvent`) + validasi timestamp.
- Reconcile saat startup: tutup sesi menggantung & bersihkan player "ghost".
- Rate limit, CORS whitelist, Helmet, secret auth untuk event ingestion, validasi environment dengan **Zod** (gagal cepat).
- Tanpa ketergantungan pada `@minecraft/server-net` (masih beta) — memakai **console JSON bridge + Companion** yang lebih stabil.

---

## Arsitektur

```
VPS A — Dashboard (aaPanel / Nginx / Node)
┌───────────────────────────────────────────────────────────┐
│  React (Vite build) ─── REST /api + Socket.IO ──► Node API│
│                         (port 3002)        └──► SQLite    │
└───────────────────────────────────────────────────────────┘
        ▲  HTTPS (POST event, X-Event-Secret)
        │
VPS B — Minecraft (BDS + Behavior Pack)
┌───────────────────────────────────────────────────────────┐
│  Bedrock Server ──► Behavior Pack (collector)             │
│       │   console JSON bridge: TOMODAKI_EVENT {...}       │
│       ▼                                                   │
│  Companion (log bridge) ──► POST /api/minecraft/events    │
└───────────────────────────────────────────────────────────┘
```

**Alur data event:**

```
Minecraft BDS (Behavior Pack)
      │  output console: TOMODAKI_EVENT {"id":...,"type":"join",...}
      ▼
Companion log bridge (stdin / file tail)
      │  HTTP POST  X-Event-Secret  (retry + backoff, in-memory queue)
      ▼
POST /api/minecraft/events  (rate limit → secret → validasi → dedup → proses)
      │
      ├──► SQLite (Prisma): Player, PlayerSession, PlayerEvent, PlayerStats
      └──► Socket.IO broadcast: player:join, player:event, players:update, ...
                    │
                    ▼
              React Frontend (update cache real-time)
```

---

## Struktur Project

```text
.
├── backend/                    # Backend Node.js + Express (ESM, plain JS — tanpa build)
│   ├── prisma/                 # schema.prisma, migrasi, dev.db (SQLite)
│   └── src/
│       ├── config/             # validasi environment (Zod)
│       ├── controllers/        # handler per resource
│       ├── routes/             # registrasi route
│       ├── middleware/         # error handler, rate limiter, request logger, auth secret
│       ├── services/           # logika database (tidak ada query Prisma di route)
│       ├── socket/             # Socket.IO (init, event, broadcaster)
│       ├── lib/                # prisma client, loadEnv, AppError
│       ├── utils/              # logger, serializers
│       └── scripts/            # test & seed
├── frontend/                   # Frontend React + Vite + TypeScript + Tailwind CSS
│   └── src/
│       ├── pages/              # Overview, Players, PlayerProfile, Activity, Statistics
│       ├── components/         # layout/, overview/, players/, statistics/, ui/
│       ├── hooks/              # useServerSocket, useLivePlaytime
│       ├── lib/                # apiClient, queryKeys, constants, format, activity
│       └── types/shared.ts     # tipe kontrak API bersama
├── minecraft/
│   ├── behavior-pack/          # Behavior Pack Script API (event collector)
│   └── companion/              # Log bridge (BDS → backend), tanpa dependency eksternal
├── deploy/                     # contoh konfigurasi Nginx (deploy/nginx.conf.example)
├── package.json                # script helper (concurrently)
└── README.md
```

---

## Tech Stack

| Layer | Teknologi |
|---|---|
| Backend | Node.js ≥ 18, Express 4, Socket.IO, Prisma 6, Zod, plain JS (ESM) |
| Database | SQLite (mudah dimigrasikan ke PostgreSQL) |
| Frontend | React 18, TypeScript 5, Vite 5, Tailwind CSS 3, React Router 6, TanStack Query 5, Recharts, Socket.IO Client |
| Minecraft | Behavior Pack (Script API `@minecraft/server` 2.9.0+), Companion (Node.js murni) |

---

## Prasyarat

- **Node.js ≥ 18** (disarankan 20+)
- **npm ≥ 9**
- (Opsional) **Pterodactyl** panel + API key untuk resource server
- (Opsional) Akses **VPS Minecraft** untuk Behavior Pack & Companion

---

## Menjalankan Secara Lokal

```bash
# 1. Install backend (postinstall otomatis menjalankan prisma generate)
cd backend
npm install
cp .env.example .env        # lalu isi konfigurasi (lihat bagian Konfigurasi)

# 2. Install frontend
cd ../frontend
npm install

# 3. Jalankan backend + frontend sekaligus (dari root)
cd ..
npm run dev
```

- **Backend** → http://localhost:3002 (`/api/health`)
- **Frontend** → http://localhost:5173 (Vite proxy `/api` & `/socket.io` → `:3002`)

Atau jalankan terpisah di dua terminal:

```bash
npm run dev:backend   # dari root, atau: cd backend && npm run dev
npm run dev:frontend  # dari root, atau: cd frontend && npm run dev
```

### Script (Root)

| Script | Fungsi |
|---|---|
| `npm run dev` | Backend + frontend bersamaan (concurrently) |
| `npm run dev:backend` | Backend (Node watch, port 3002) |
| `npm run dev:frontend` | Frontend (Vite, port 5173) |
| `npm run start:backend` | Backend produksi |
| `npm run build:frontend` | Build frontend (`tsc --noEmit` + `vite build`) → `frontend/dist` |

---

## Konfigurasi

Semua file `.env` **tidak di-commit** (lihat `.gitignore`). Salin dari `.env.example` masing-masing.

### Backend — `backend/.env`

| Variabel | Wajib | Keterangan |
|---|---|---|
| `NODE_ENV` | — | `development` / `production` / `test` (default `development`) |
| `PORT` | — | Port HTTP (default `3002`) |
| `DATABASE_URL` | ✅ | Koneksi SQLite, relatif terhadap `prisma/schema.prisma` (`file:./dev.db`) |
| `CORS_ORIGIN` | — | Origin yang diizinkan, pisahkan koma (`http://localhost:5173`) |
| `PTERODACTYL_URL` / `_API_KEY` / `_SERVER_ID` | — | Pterodactyl Client API (opsional — dashboard tetap jalan tanpa ini) |
| `SERVER_POLL_INTERVAL_MS` | — | Interval polling resource Pterodactyl (default `15000`) |
| `MINECRAFT_POLL_INTERVAL_MS` | — | Interval polling ping Minecraft (default `15000`) |
| `MINECRAFT_HOST` / `MINECRAFT_PORT` | — | Host & port UDP server Minecraft untuk ping status |
| `STORE_MOB_KILL_EVENTS` | — | Simpan detail event `mob_kill` (`true`/`false`); statistik tetap bertambah |
| `MINECRAFT_EVENT_SECRET` | ✅* | Secret auth `POST /api/minecraft/events`. Harus sama dengan `EVENT_SECRET` Companion. Endpoint aktif hanya jika terisi |
| `EVENT_RATE_LIMIT` | — | Rate limit endpoint event (request/menit/IP, default `300`) |
| `PUBLIC_RATE_LIMIT` | — | Rate limit public API (request/menit/IP, default `300`) |
| `TRUST_PROXY` | — | Jumlah proxy di depan (`0` langsung, `1` di belakang Nginx) |

\* Wajib jika ingin menerima event dari Minecraft.

### Frontend — `frontend/.env`

| Variabel | Keterangan |
|---|---|
| `VITE_API_URL` | Base URL API absolut (mis. `https://api.domain.com`). **Kosongkan** untuk memakai same-origin / proxy dev |

---

## Database

**SQLite + Prisma** — skema di `backend/prisma/schema.prisma`.

```bash
cd backend
npx prisma migrate dev --name <nama>   # buat & jalankan migrasi
npx prisma migrate deploy              # jalankan migrasi (produksi)
npx prisma generate                    # regenerate client (otomatis saat npm install)
npx prisma studio                      # inspeksi data (dev)
```

### Model

| Model | Deskripsi |
|---|---|
| `Player` | Identitas player (xuid, name, role, avatarUuid, dimensi, online) |
| `PlayerSession` | Sesi join/leave + playtime |
| `PlayerEvent` | Aktivitas player (join, death, kill, dsb.) |
| `PlayerStats` | Statistik kumulatif (1:1 dengan Player) |
| `ServerSnapshot` | Telemetri berkala untuk grafik histori |
| `ProcessedEvent` | Idempotensi event collector (anti duplikat) |
| `ServerConfig` | Konfigurasi server terakhir yang persist (single row id=1) |

### Service Layer

Semua logika database berada di `backend/src/services/` — **tidak ada query Prisma langsung di route**:

- `playerService` — findOrCreatePlayer, setOnline/Offline, updateDimension
- `sessionService` — start/finish session + kalkulasi playtime
- `eventService` — createPlayerEvent, getActivity (cursor pagination)
- `statsService` — increment (atomic), getPlayerStats, getLeaderboard
- `serverSnapshotService` — snapshot & history (downsample)
- `serverConfigService` — persist gamemode/difficulty/allowCheats/version/worldDay
- `collectorService` / `processedEventService` — pipeline event + dedup
- `minecraftPingService` / `pterodactylService` / `serverMonitor` — polling status & resource
- `reconcileService` — tutup sesi menggantung & player ghost saat startup
- `avatarService` — pool UUID avatar (mc-heads.net)
- `composite.js` — handler transaksional (join/leave/death/kill/spawn/dimension) memakai `prisma.$transaction`

---

## API Reference

Base URL: `/api` — seluruh endpoint public tunduk pada rate limit. Error dikembalikan dalam format konsisten:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "..." } }
```

### REST

| Method | Endpoint | Deskripsi |
|---|---|---|
| `GET` | `/health` | Status aplikasi |
| `GET` | `/server` | Gabungan status Minecraft + resource Pterodactyl |
| `GET` | `/server/status` | Status Minecraft Bedrock (online, version, players, ping) |
| `GET` | `/server/resources` | Resource server (CPU, RAM, Disk, uptime, network) |
| `GET` | `/server/history?period=24h\|7d` | Histori jumlah player (downsample) |
| `GET` | `/server/summary?period=24h\|7d` | Ringkasan histori + aktivitas hari ini |
| `GET` | `/players?search=&online=&sort=&page=&pageSize=` | Daftar player (pagination) |
| `GET` | `/players/online` | Player yang sedang online |
| `GET` | `/players/recent` | Player terakhir terlihat |
| `GET` | `/players/:id` | Profil player |
| `GET` | `/players/:id/stats` | Statistik player |
| `GET` | `/players/:id/activity?limit=&cursor=` | Timeline aktivitas player |
| `GET` | `/activity?type=&player=&from=&to=&cursor=&limit=` | Timeline aktivitas global (cursor pagination) |
| `GET` | `/leaderboards?sort=&limit=` | Leaderboard (sort: `playtime`, `deaths`, `playerKills`, `mobKills`, `joins`, `level`, `ironIngot`, `goldIngot`, `diamond`, `emerald`) |
| `POST` | `/minecraft/events` | **Secure** — terima event collector (auth secret + rate limit + dedup) |
| `POST` | `/minecraft/server-info` | **Secure** — terima konfigurasi server dari Companion |

**Dev endpoint** (hanya aktif saat `NODE_ENV=development`):

| Method | Endpoint | Deskripsi |
|---|---|---|
| `POST` | `/dev/events` | Simulasi broadcast socket `{ "event": "<socket_event>", "data": {...} }` |
| `POST` | `/dev/collector/events` | Simulasi event dari Minecraft collector → database + broadcast |

### Socket.IO Events

Klien terhubung ke `/socket.io`. Event yang di-broadcast:

| Event | Deskripsi |
|---|---|
| `server:status` | Status Minecraft terbaru |
| `server:resources` | Resource server terbaru |
| `player:join` | Player bergabung |
| `player:leave` | Player keluar |
| `player:event` | Aktivitas player baru |
| `player:dimension` | Pergantian dimensi |
| `players:update` | Perubahan status player (online/dimensi) |

### Jenis Event Collector

Dikirim oleh Behavior Pack / Companion ke `POST /api/minecraft/events`:

`join` · `leave` · `spawn` · `respawn` · `dimension_change` · `death` · `player_kill` · `mob_kill` · `xp_update` · `item_collect` · `world_day`

`world_day` adalah event tingkat server (bukan aktivitas player) dan tidak muncul di timeline aktivitas.

---

## Frontend

Halaman (React Router):

| Route | Halaman |
|---|---|
| `/` | **Overview** — status hero, occupancy, online players, info server, resources, recent activity |
| `/players` | **Players** — daftar player (search, filter online, sort, pagination) |
| `/players/:id` | **Player Profile** — detail, stats, recent activity |
| `/activity` | **Activity** — timeline dengan filter grup + infinite scroll + realtime |
| `/statistics` | **Statistics** — 5 leaderboard (top 10) + history chart (24h/7d) |

Struktur `frontend/src/`:

- **Layout** — `components/layout/AppLayout.tsx` (Navbar + Outlet) + `Navbar` (responsive, LIVE indicator)
- **API Client** — `lib/apiClient.ts` (fetch wrapper typed, `ApiError`), `lib/queryKeys.ts` (TanStack Query keys terpusat)
- **Socket.IO** — `hooks/useServerSocket.tsx` (provider + hook, single socket, reconnect, update query cache), `hooks/useLivePlaytime.ts`
- **UI Components** — `components/ui/` (`Spinner`, `ErrorState`, `EmptyState`, `Card`, `Badge`, `Avatar`, `EventBadge`, `ActivityMessage`, `LivePlaytime`, `NotFound`, `Select`)
- **Overview** — `ServerHeroStatus` (status + occupancy bar), `OnlinePlayers`, `ServerInfoCard`, `ServerResources`, `RecentActivity`; util `format.ts`, `constants.ts`, `activity.ts`, `icons.tsx`
- **Players** — `PlayersPage` (search/filter/sort/pagination), `PlayerCard`, `PlayerProfilePage` (`/players/:id` + 404 UI), `StatItem`
- **Statistics** — `LeaderboardPanel` (5 leaderboard, top 10, player klik), `PlayerHistoryChart` (AreaChart Recharts, toggle 24h/7d, summary: peak/avg/unique players/playtime)
- **Shared Types** — `types/shared.ts` sebagai kontrak API bersama (dipakai seluruh halaman)

---

## Testing

Script test berada di `backend/src/scripts/`. Jalankan dari root atau `backend/`:

```bash
# dari root
npm --prefix backend run api:test

# atau dari folder backend
cd backend
npm run db:test            # database layer
npm run service:test       # service layer
npm run socket:test        # Socket.IO + broadcast
npm run pterodactyl:test   # integrasi Pterodactyl (mock)
npm run minecraft:test     # ping Minecraft (mock)
npm run collector:test     # pipeline collector
npm run events:test        # pipeline event
npm run mobkill:test       # event mob kill
npm run ingestion:test     # endpoint aman /api/minecraft/events
npm run api:test           # seluruh endpoint public API
npm run reliability:test   # reconcile & dedup
npm run security:test      # audit (XUID, credential, auth, 404 generic)
npm run seed               # data contoh
```

Lint & typecheck:

```bash
cd backend  && npm run lint
cd frontend && npm run lint
cd frontend && npm run typecheck
```

---

## Integrasi Minecraft

Event player dikumpulkan di sisi server Minecraft dalam dua tahap: **Behavior Pack**
(collector di dalam game) dan **Companion** (log bridge yang meneruskan ke backend).

```
BDS console: TOMODAKI_EVENT {"id":"...","type":"join","player":{...},...}
        │
        v
Companion (VPS Minecraft / host)
        │  HTTP POST  X-Event-Secret  + retry/backoff
        v
Backend POST /api/minecraft/events  (VPS dashboard)
```

### 1. Behavior Pack

Folder `minecraft/behavior-pack/` — event collector **Script API** (`@minecraft/server`).
**TIDAK mengubah gameplay**, murni collector.

| File | Fungsi |
|---|---|
| `manifest.json` | Manifest Behavior Pack + modul script |
| `scripts/main.js` | Listener event: join, leave, spawn/respawn, dimension, death, kill, XP, item, world day |
| `scripts/events.js` | Helper identitas player (XUID + fallback) & normalisasi dimension |
| `scripts/transport.js` | Transport event ke console (console JSON bridge) |

**Event yang ditangkap:**

| Event | Sumber | Keterangan |
|---|---|---|
| `join` / `leave` | `playerJoin` / `playerLeave` | Sesi player |
| `spawn` / `respawn` | `playerSpawn` (`initialSpawn`) | Dibedakan spawn awal vs respawn |
| `dimension_change` | Tracking + polling dimensi | from/to (overworld/nether/the_end) |
| `death` | `entityDie` | cause (player/mob/damage), dimension |
| `player_kill` | `entityDie` + killer player | via `targetPlayer` pada event death |
| `mob_kill` | `entityDie` + mob dibunuh player | mobType, dimension |
| `xp_update` | Polling XP (~3 detik) | level + xpProgress (0-100), hanya dikirim saat berubah |
| `item_collect` | `entityItemPickup` + `entityItemDrop` + polling inventory | itemType, itemStatKey, count — anti double-count |
| `world_day` | `world.getDay()` polling | dikirim saat nilai berubah |

**Statistik yang dikumpulkan:**
- **XP Player** — `xp_update` mengirim `level` dan `xpProgress` (persen menuju level berikutnya). Polling berkala, hanya dikirim jika berubah (hemat bandwidth).
- **Item yang pernah didapat** — `item_collect` melacak total kumulatif dari `minecraft:iron_ingot`, `minecraft:gold_ingot`, `minecraft:diamond`, `minecraft:emerald`. Memakai hybrid `entityItemPickup`/`entityItemDrop` + polling inventory dengan **Credit/Debit Pool** (anti double-count): item yang di-drop sendiri lalu dipungut ulang tidak dihitung ulang. Pool di-persist ke world dynamic property (bertahan restart) dengan TTL 10 menit.
- **World day** — hari in-game dikirim ke backend dan disimpan di `ServerConfig`.

**Persyaratan API:**
- `@minecraft/server` **2.9.0+** (`min_engine_version` 1.21+). Diuji pada **Minecraft Bedrock 1.26.45**.
- **Early execution**: API native seperti `world.getAllPlayers()` tidak boleh dipanggil di top-level modul. Semua inisialisasi player yang sudah online di-defer ke tick pertama via `system.run(...)`. Event subscription & `system.runInterval` tetap aman di top-level.

**Identitas player (strategi fallback):** prioritas `player.xuid` → `null` (backend memakai `name` sebagai fallback). Nama tidak dijadikan satu-satunya primary key selama XUID tersedia.

**Transport — console JSON bridge (satu-satunya):** semua event dikeluarkan sebagai satu baris JSON dengan prefix `TOMODAKI_EVENT` ke console BDS. `@minecraft/server-net` **tidak dipakai** (masih beta). Baris ini dibaca oleh Companion.

**Cara install ke BDS:**

1. Salin folder `minecraft/behavior-pack/` ke server BDS:
   - `worlds/<nama-world>/behavior_packs/<nama-pack>/`, atau
   - `behavior_packs/<nama-pack>/` (world-level pack).
2. Daftarkan di `worlds/<nama-world>/world_behavior_packs.json`:
   ```json
   [
     {
       "pack_id": "2f4a8c10-5d3b-4b6e-9f2a-7c1d8e9b0a3f",
       "version": [1, 0, 0]
     }
   ]
   ```
   > `pack_id` harus sama dengan `uuid` pada `header` di `manifest.json`.
3. (Jika perlu) atur `behavior-pack-folders=behavior_packs` di `server.properties`.
4. Jalankan server. Cek log startup:
   ```
   [TOMODAKI] TOMODAKI event collector dimulai (versi 1.2.0)
   ```
   Saat player join, muncul `[TOMODAKI] join: <nama>` dan di console terdapat baris `TOMODAKI_EVENT {...}`.

### 2. Companion

Folder `minecraft/companion/` — log bridge **tanpa dependency eksternal** (murni modul `node:` bawaan). Membaca baris `TOMODAKI_EVENT` dari **file log** (Pterodactyl, direkomendasikan) atau **stdin**, lalu meneruskannya ke backend dengan retry/backoff dan in-memory queue.

> Wajib untuk arsitektur **split-VPS** (BDS di VPS terpisah dari dashboard).

**Persyaratan:** Node.js ≥ 18 · koneksi VPS B → VPS A via **HTTPS 443** terbuka.

**Konfigurasi** — salin `.env.example` → `.env` (nilai dari environment proses `export`/PM2 menimpa `.env`):

| Var | Keterangan |
|---|---|
| `BACKEND_URL` | URL backend, mis. `https://api.domain.com/api/minecraft/events` |
| `EVENT_SECRET` | WAJIB sama dengan `MINECRAFT_EVENT_SECRET` di `.env` backend. Kosong → event ditolak (503/401) |
| `LOG_FILE` | Path **host** volume Pterodactyl ke file console BDS. Kosong = mode stdin |
| `RETRY_DELAY_MS` / `MAX_RETRIES` | Retry & backoff pengiriman (default 2000 / 5) |
| `POLL_INTERVAL_MS` | Interval polling file log (default 1000) |
| `MAX_QUEUE` | Batas antrian event di-memory; buang tertua saat penuh (default 2000) |
| `SERVER_PROPERTIES_PATH` | Path host ke `server.properties`. Kosongkan → diturunkan otomatis dari folder `LOG_FILE` |
| `PERMISSIONS_PATH` | Path host ke `permissions.json`. Kosongkan → diturunkan otomatis dari folder `LOG_FILE` |
| `SERVER_INFO_POLL_INTERVAL_MS` | Interval kirim konfigurasi server ke backend (default 30000) |
| `OWNER_XUIDS` | XUID yang dipaksa ber-role `Owner` (comma-separated), menang atas `permissions.json` |

**Menjalankan:**

```bash
cd minecraft/companion
cp .env.example .env        # isi BACKEND_URL, EVENT_SECRET, LOG_FILE

# Mode file (Pterodactyl) — direkomendasikan
node index.js
# atau dengan PM2:
pm2 start ecosystem.config.js
pm2 save
pm2 logs tomodaki-companion

# Mode stdin (BDS langsung / wrapper)
./bedrock_server ... | node /path/to/minecraft/companion/index.js
```

> **Penting — setelah mengubah `.env`:** jangan pakai `pm2 restart` (PM2 memakai env lama yang ter-cache). Wajib: `pm2 delete tomodaki-companion` lalu `pm2 start ecosystem.config.js` + `pm2 save`.

> **Penting — path file log Pterodactyl** (container vs host): di container `/home/container/logs/tomodaki-console.log`, di host `/var/lib/pterodactyl/volumes/<UUID>/logs/tomodaki-console.log`. Companion berjalan di **host**, jadi `LOG_FILE` harus pakai **path host**.

**Menyiapkan file log di Pterodactyl** — BDS tidak selalu menulis `latest.log`. Alirkan stdout server ke file dengan `tee` pada **Startup Command** panel:

```bash
mkdir -p /home/container/logs && ./bedrock_server 2>&1 | tee -a /home/container/logs/tomodaki-console.log
```

`tee -a` tetap meneruskan output ke console panel sekaligus menulis ke file yang di-tail companion.

**Server config (gamemode / difficulty / allow-cheats):** ping RakNet Bedrock **tidak menyertakan `difficulty`**, jadi Companion membaca `server.properties` (langsung dari host VPS B) dan mengirim **hanya 3 key** ke backend:

```
server.properties → POST /api/minecraft/server-info (X-Event-Secret)
```

Backend menyimpan nilainya di `ServerConfig` (persist), lalu menggabungkannya ke `GET /api/server/status`. `BACKEND_URL` diubah otomatis (`…/events` → `…/server-info`). Log sukses:

```
[TOMODAKI-COMPANION] Server info terkirim: {"gamemode":"survival","difficulty":"easy","allowCheats":false}
```

**Role player:** Companion membaca `permissions.json` BDS (format `[{"permission":"operator","xuid":"..."}]`). Role = nilai `permission` dengan huruf pertama kapital (`Operator`, `Admin`, dst.); player yang tidak terdaftar → default `Member` di backend. XUID di `OWNER_XUIDS` dipaksa `Owner`.

**Enrichment XUID (penting untuk identitas player):** `@minecraft/server` (versi 1.8.x) tidak mengekspos `player.xuid`, sehingga event dari behavior pack berisi `xuid: null`. Tanpa XUID, backend akan membuat **player baru untuk setiap event** → pemain sama tampil beberapa kali. Companion mengatasinya dengan membaca baris XUID yang ditulis BDS sendiri:

- `Player connected: <nama>, xuid: <xuid>`
- `Player Spawned: <nama> xuid: <xuid>, pfid: ...`

lalu menyimpan peta `nama → xuid` dan mengisinya ke event yang `xuid: null`. **Pastikan companion sudah hidup sebelum player join** — baris XUID yang sudah lewat sebelum companion start tidak diproses ulang (mulai membaca dari akhir file).

---

## Deployment

Arsitektur target: **split-VPS** — dashboard di VPS aaPanel, Minecraft (BDS + Behavior Pack + Companion) di VPS terpisah.

```
VPS A (aaPanel) — dashboard
  ├─ Nginx : frontend static + proxy /api + /socket.io (WebSocket) + HTTPS
  └─ Node backend (PM2) + SQLite (prisma/dev.db)

VPS B (Minecraft)
  ├─ Bedrock Server + Behavior Pack collector
  └─ Companion log bridge → forward event ke VPS A
```

**Prasyarat:**
- **VPS A**: aaPanel terinstall, Node.js ≥ 18 (via aaPanel → App Store → Node.js), domain sudah diarahkan (A record) ke IP VPS A.
- **VPS B**: Bedrock Dedicated Server (bisa dikelola Pterodactyl), Node.js ≥ 18 (untuk companion), Behavior Pack terpasang.
- Koneksi jaringan:
  - VPS A → VPS B: **UDP `<port>`** (default 19132) untuk ping status.
  - VPS B → VPS A: **HTTPS (443)** untuk pengiriman event.

### Langkah 1 — Build di VPS A

```bash
# Salin project ke VPS A (git clone / rsync, JANGAN sertakan node_modules & .env)
cd /www/wwwroot/tomodaki/backend

npm ci                                  # install + prisma generate (postinstall)
npx prisma migrate deploy               # hanya jika ada migrasi baru / DB baru
```

> `npm ci` menjalankan `postinstall` (prisma generate) otomatis. Backend plain JS — **tidak perlu build**.

### Langkah 2 — Konfigurasi `.env` produksi (VPS A)

```env
NODE_ENV=production
PORT=3002
DATABASE_URL="file:./dev.db"

# Frontend & API same-origin → VITE_API_URL dikosongkan saat build (lihat Langkah 3)
CORS_ORIGIN="https://tomodaki.example.com"

# Pterodactyl (jika panel di server lain)
PTERODACTYL_URL=
PTERODACTYL_API_KEY=...   # hanya di .env, jangan di-commit
PTERODACTYL_SERVER_ID=...

SERVER_POLL_INTERVAL_MS=15000        # Pterodactyl (jangan terlalu agresif)
MINECRAFT_POLL_INTERVAL_MS=5000      # ping Minecraft (UDP ringan)

# Minecraft server di VPS B
MINECRAFT_HOST=
MINECRAFT_PORT=

STORE_MOB_KILL_EVENTS=true

# Secret event — WAJIB sama dengan EVENT_SECRET di companion (VPS B)
MINECRAFT_EVENT_SECRET=<random-hex-64>

EVENT_RATE_LIMIT=300
PUBLIC_RATE_LIMIT=300

# 1 proxy (Nginx) di depan backend
TRUST_PROXY=1
```

### Langkah 3 — Build frontend dengan URL same-origin

Frontend dan API di-serve dari domain yang sama (via Nginx), jadi gunakan relative URL (tanpa `VITE_API_URL`):

```bash
cd /www/wwwroot/tomodaki/frontend
rm -f .env                       # hapus .env dev (agar VITE_API_URL kosong)
npm ci
npm run build                    # build frontend → frontend/dist
```

> Jika ingin frontend memanggil API absolut, set `VITE_API_URL=https://tomodaki.example.com` di `frontend/.env` sebelum build.

### Langkah 4 — Jalankan backend dengan PM2

```bash
cd /www/wwwroot/tomodaki

# Backend plain JS — jalan langsung dari source (tidak perlu build).
pm2 start /www/wwwroot/tomodaki/backend/src/index.js --name tomodaki-api --cwd /www/wwwroot/tomodaki/backend
pm2 save
pm2 startup                      # auto-restart saat reboot
# Saat source backend diubah, cukup restart: pm2 restart tomodaki-api
# (atau pakai watch: pm2 start .../backend/src/index.js --name tomodaki-api --watch)
```

Cek: `pm2 logs tomodaki-api` → muncul log `TOMODAKI Dashboard API berjalan`.

### Langkah 5 — Konfigurasi Nginx + HTTPS (aaPanel)

1. Buat site di aaPanel untuk domain (root = `/www/wwwroot/tomodaki/web/dist`).
2. Salin isi `deploy/nginx.conf.example` ke konfigurasi site (atau set Reverse Proxy manual untuk `/api` dan `/socket.io` ke `127.0.0.1:3002`).
3. **Sertakan `proxy_set_header` WebSocket** pada `/socket.io/` (sudah di contoh).
4. Aktifkan SSL via aaPanel (Let's Encrypt) → HTTP otomatis redirect ke HTTPS.

### Langkah 6 — VPS B: Behavior Pack + Companion

1. Install Behavior Pack `minecraft/behavior-pack/` ke BDS (lihat [Bagian Behavior Pack](#1-behavior-pack)).
2. Jalankan Companion (mode file untuk Pterodactyl):
   ```bash
   cd /path/to/minecraft/companion
   cp .env.example .env
   # isi: BACKEND_URL="https://tomodaki.example.com/api/minecraft/events"
   #       EVENT_SECRET="<sama-dengan-backend>"
   #       LOG_FILE="/path/to/bds/logs/latest.log"   # untuk Pterodactyl
   pm2 start ecosystem.config.js
   pm2 save
   ```
   Detail: lihat [Bagian Companion](#2-companion).

### Langkah 7 — Verifikasi

```bash
# Status API
curl https://tomodaki.example.com/api/health          # {"status":"ok"}
curl https://tomodaki.example.com/api/server/status   # online/offline + players

# Realtime (dari browser)
# Buka domain → Overview. Saat player join, LIVE activity muncul otomatis.

# Companion (VPS B)
pm2 logs tomodaki-companion   # harus ada "OK join <nama>"
```

---

## Troubleshooting

| Gejala | Penyebab / Solusi |
|---|---|
| `/api/server/status` offline terus | Firewall VPS B blokir UDP port; cek `MINECRAFT_HOST/PORT` |
| Event tidak masuk DB | Companion tidak jalan / `EVENT_SECRET` beda / `BACKEND_URL` salah |
| Socket tidak realtime | Nginx `/socket.io/` kurang header `Upgrade`/`Connection: upgrade` |
| 429 di backend | Polling Pterodactyl terlalu cepat → naikkan `SERVER_POLL_INTERVAL_MS` |
| XUID tampil di frontend | Gunakan build lama / cache → rebuild frontend |
| Log companion `EVENT_SECRET kosong - event akan ditolak backend` | Isi `EVENT_SECRET` (sama dengan `MINECRAFT_EVENT_SECRET` di VPS A) |
| `Ditolak backend (HTTP 401)` | Secret tidak cocok dengan `MINECRAFT_EVENT_SECRET` |
| `Gagal setelah ... percobaan` | HTTPS 443 dari VPS B → VPS A diblokir, atau `BACKEND_URL` salah |
| `Mode file` tapi tidak ada `OK` | `LOG_FILE` bukan path host yang benar, atau file belum menghasilkan baris `TOMODAKI_EVENT` |
| Event hilang saat server restart | Companion mulai membaca dari akhir file; event lama tidak diulang (normal) |
| Pemain sama tampil beberapa kali | Companion mati saat player join → baris XUID tidak terbaca; pastikan companion hidup sebelum join |
