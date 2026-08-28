# TOMODAKI SERVER Dashboard

Dashboard untuk **TOMODAKI SERVER** — Minecraft Bedrock Survival Server yang berjalan di VPS.

> **Status: PHASE 1 selesai** — monorepo + shared types.
> Fitur server (Pterodactyl, Minecraft ping, Behavior Pack, database, dashboard lengkap)
> akan ditambahkan pada fase berikutnya sesuai `TASK.md`.

## Struktur Monorepo

```text
.
├── apps/
│   ├── web/            # Frontend React + Vite + TypeScript
│   └── api/            # Backend Node.js + Express + TypeScript
├── packages/
│   └── shared/         # Tipe & interface bersama frontend & backend (@tomodaki/shared)
├── minecraft/
│   └── behavior-pack/  # Behavior Pack Bedrock (dibangun pada PHASE 6)
├── prisma/             # Prisma schema & migration (dibangun pada PHASE 2)
├── package.json        # npm workspaces + root scripts
└── tsconfig.base.json  # base TypeScript config (strict)
```

## Persyaratan

- Node.js >= 18 (disarankan 20+)
- npm >= 9

## Setup & Menjalankan

```bash
npm install        # install semua workspace + build @tomodaki/shared (postinstall)
npm run dev        # jalankan shared (watch) + api (3001) + web (5173)
```

- Frontend: <http://localhost:5173>
- Backend API: <http://localhost:3001>

> Catatan: `@tomodaki/shared` harus ter-build terlebih dahulu agar tipe ter-resolve.
> Root scripts (`dev`, `build`, `typecheck`) sudah menangani urutan ini otomatis.

## Script Tersedia

| Script | Fungsi |
|---|---|
| `npm run dev` | Menjalankan shared (watch) + API + Web dalam mode development |
| `npm run build` | Build `shared` → `api` → `web` |
| `npm run lint` | ESLint pada seluruh workspace |
| `npm run typecheck` | TypeScript typecheck pada seluruh workspace |

## Environment

- **Backend (root):** salin `.env.example` menjadi `.env` — dibaca oleh `apps/api` dan Prisma CLI.
- **Frontend:** salin `apps/web/.env.example` menjadi `apps/web/.env` (dipakai mulai fase integrasi API).
- Jangan pernah commit file `.env`.

## Database (SQLite + Prisma)

- Skema database: `prisma/schema.prisma`
- Jalankan migrasi pertama (sudah dilakukan): `npm run prisma:migrate -- --name init`
- Migration baru: `npm run prisma:migrate -- --name <nama>`
- Generate client: `npm run prisma:generate` (juga berjalan otomatis saat `npm install`)
- Uji CRUD database: `npm run db:test`
- Uji service layer (transaksi + statistik): `npm run service:test`
- Visualisasi data: `npm run prisma:studio`

Database SQLite lokal tersimpan di `prisma/dev.db` (tidak di-commit).

### Service Layer (Backend)

Semua logika database berada di `apps/api/src/services/` — **tidak ada query Prisma langsung di route**:

- `playerService` — findOrCreatePlayer, setOnline/Offline, updateDimension
- `sessionService` — start/finish session + kalkulasi playtime
- `eventService` — createPlayerEvent, getRecentActivity
- `statsService` — increment (atomic), getPlayerStats, getLeaderboard
- `serverSnapshotService` — snapshot & history
- `composite.ts` — handler transaksional (join/leave/death/kill/spawn/dimension) memakai `prisma.$transaction`

### API & Realtime (PHASE 3)

Struktur backend production-ready di `apps/api/src/` (`config`, `controllers`, `routes`,
`middleware`, `socket`, `services`, `lib`, `utils`):

- `GET /api/health` → `{ "status": "ok" }`
- `GET /api/server` → gabungan status Minecraft + resources Pterodactyl
- `GET /api/server/status` → status Minecraft Bedrock (online/offline, version, gamemode, players, ping)
- `GET /api/server/resources` → resource server (CPU, RAM, Disk, uptime, network)
- `GET /api/server/history?period=24h|7d` → histori player count (downsample)
- `GET /api/players` (search, online, sort, page/pageSize) · `/online` · `/recent` · `/:id` · `/:id/stats` · `/:id/activity`
- `GET /api/activity` (type, player, from, to, cursor, limit) — timeline dengan cursor pagination
- `GET /api/leaderboards?sort=&limit=` — whitelist: playtime/deaths/playerKills/mobKills/joins
- `POST /api/minecraft/events` — secure endpoint untuk event collector (auth secret, rate limit, timestamp, dedup)
- CORS (whitelist origin), Helmet, JSON body limit, request logging, centralized error handler
- Validasi environment dengan **Zod** saat startup (gagal cepat jika `.env` tidak lengkap)
- **Socket.IO** dengan event realtime:
  `server:status`, `server:resources`, `player:join`, `player:leave`, `player:event`,
  `player:dimension`, `players:update`
- **Dev endpoint** (hanya `NODE_ENV=development`):
  - `POST /api/dev/events` — simulasi broadcast socket
    body `{ "event": "<nama_event>", "data": { ... } }`
  - `POST /api/dev/collector/events` — simulasi event dari Minecraft collector
    (join/leave/spawn/respawn) → database + broadcast socket

## Frontend (PHASE 9)

Struktur `apps/web/src/`:

- **Layout** — `AppLayout` (Navbar + Outlet) + `Navbar` (responsive, 4 nav, LIVE indicator)
- **Pages** — `OverviewPage`, `PlayersPage`, `ActivityPage`, `StatisticsPage` (router `/`, `/players`, `/activity`, `/statistics`)
- **API Client** — `lib/apiClient.ts` (fetch wrapper, typed, `ApiError`), `lib/queryKeys.ts` (TanStack Query keys)
- **Socket.IO** — `hooks/useServerSocket.tsx` (provider + hook, single socket, reconnect, update query cache)
- **UI Components** — `Spinner`, `ErrorState`, `EmptyState` (reusable)
- **Overview (PHASE 10)** — `ServerHeroStatus` (status + occupancy bar), `OnlinePlayers`, `ServerInfoCard`, `ServerResources`, `RecentActivity`; util `format.ts`, `constants.ts`, `activity.ts`
- **Players (PHASE 11)** — `PlayersPage` (search/filter/sort/pagination), `PlayerCard`, `PlayerProfilePage` (`/players/:id` + 404 UI), `StatItem`, `NotFound`
- **Activity (TASK 33)** — `ActivityPage` (filter grup + `useInfiniteQuery` cursor pagination + Load More + realtime)
- **Statistics (TASK 34)** — `StatisticsPage` + `LeaderboardPanel` (5 leaderboard, top 10, player klik)
- **History Chart (TASK 35)** — `PlayerHistoryChart` (AreaChart Recharts, toggle 24h/7d, summary: peak/avg/unique players/playtime)
- **Reliability (PHASE 14)** — `reconcileService` (tutup sesi + offline saat startup & deteksi server restart), dedup event (`ProcessedEvent`), test `reliability:test`
- **Security & Privacy (PHASE 15)** — public rate limit, `TRUST_PROXY`, body-parser errors (413/400), audit test (XUID, credential, auth, 404 generic)

Teknologi: **React 18 + TypeScript + Vite + Tailwind CSS 3 + React Router 6 + TanStack Query 5 + Socket.IO Client**

Script test: `npm run api:test` — uji public API (server, players, activity, leaderboards)

### Script Test Backend

Dari root:
- `db:test`, `service:test` — database & service layer
- `socket:test` — Socket.IO + broadcast
- `pterodactyl:test`, `minecraft:test` — integrasi (mock server)
- `collector:test`, `events:test`, `mobkill:test` — pipeline event
- `ingestion:test` — endpoint aman `/api/minecraft/events`
- `api:test` — semua endpoint public API

Jalankan `npm run dev` lalu buka <http://localhost:5173> untuk dashboard.

## Deployment (aaPanel + Split-VPS)

Panduan lengkap: **`deploy/README.md`** (konfigurasi Nginx contoh: `deploy/nginx.conf.example`).

Arsitektur target: VPS aaPanel (dashboard + backend) terpisah dari VPS Minecraft
(BDS + Behavior Pack + **companion log bridge** di `minecraft/companion/`).

- Backend ping Minecraft via `MINECRAFT_HOST`/`MINECRAFT_PORT`.
- Event collector → backend via HTTP (`@minecraft/server-net`) **atau**
  **companion log bridge** (mode stdin / file `logs/latest.log` untuk Pterodactyl).
- Frontend & API same-origin di belakang Nginx (tanpa `VITE_API_URL`), atau
  set `VITE_API_URL` absolut jika dipisah.

## Minecraft Behavior Pack (PHASE 6)

Folder `minecraft/behavior-pack/` berisi **TOMODAKI Event Collector** (Script API):

- `manifest.json` + `scripts/` (`main.js`, `events.js`, `transport.js`)
- Menangkap event: `playerJoin`, `playerLeave`, `playerSpawn` (spawn awal vs respawn)
- Transport: HTTP (`@minecraft/server-net`, best-effort) → fallback **console JSON bridge**
- Identitas player: XUID dengan fallback name

Dokumentasi instalasi ke Bedrock Dedicated Server: **`minecraft/behavior-pack/README.md`**.

## Workspace

- `@tomodaki/shared` — tipe bersama yang diimpor oleh frontend & backend.
- `@tomodaki/api` — backend Express.
- `@tomodaki/web` — frontend React + Vite.

Dokumentasi lengkap (deployment, behavior pack, Pterodactyl, dll) menyusul di `TASK.md` fase berikutnya.
