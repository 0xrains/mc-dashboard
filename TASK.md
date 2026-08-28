# TASK.md — TOMODAKI SERVER Dashboard

## Project Goal

Bangun sebuah website dashboard untuk **TOMODAKI SERVER**, sebuah Minecraft Bedrock Survival Server yang berjalan di VPS menggunakan Pterodactyl.

Website harus dapat menampilkan:

- Status server online/offline
- Jumlah player online dan maksimal player
- Daftar player yang sedang online
- Informasi server:
  - Version
  - Gamemode
  - Difficulty
  - Ping
- Resource server:
  - CPU
  - RAM
  - Disk
  - Uptime
- Live player activity:
  - Join
  - Leave
  - Spawn
  - Respawn
  - Death
  - Player kill
  - Mob kill
  - Dimension change
- Current dimension setiap player:
  - Overworld
  - Nether
  - The End
- Statistik player:
  - Total playtime
  - Deaths
  - Player kills
  - Mob kills
  - Total joins
  - First joined
  - Last seen
- Leaderboard
- Riwayat aktivitas player
- Grafik histori jumlah player

Project harus dibuat modular, aman, mudah dikembangkan, dan dapat dijalankan di VPS.

---

# Technology Stack

Gunakan stack berikut:

## Frontend

- React
- Vite
- TypeScript
- Tailwind CSS
- React Router
- TanStack Query
- Socket.IO Client
- Recharts

## Backend

- Node.js
- Express
- TypeScript
- Socket.IO

## Database

Gunakan:

- SQLite
- Prisma ORM

Database harus dapat dengan mudah dimigrasikan ke PostgreSQL jika nanti diperlukan.

## Minecraft Integration

Gunakan:

- Minecraft Bedrock Dedicated Server
- Minecraft Bedrock Script API
- Behavior Pack

## Server Integration

Gunakan:

- Pterodactyl Client API

## Deployment

Gunakan:

- Ubuntu VPS
- AaPanel
- Docker Compose jika memungkinkan

---

# General Development Rules

AI Agent harus mengikuti aturan berikut selama mengerjakan project.

1. Kerjakan task secara berurutan.
2. Jangan melanjutkan ke task berikutnya jika task sebelumnya belum selesai.
3. Setelah menyelesaikan setiap task:
   - jelaskan apa yang telah dibuat,
   - sebutkan file yang dibuat atau diubah,
   - berikan perintah untuk menjalankan atau menguji hasilnya.
4. Jangan menyimpan credential di source code.
5. Semua credential harus menggunakan `.env`.
6. Jangan pernah expose Pterodactyl API key ke frontend.
7. Gunakan TypeScript strict mode.
8. Buat reusable component.
9. Gunakan struktur folder yang mudah dipahami.
10. Buat error handling yang jelas.
11. Tambahkan validation pada seluruh input API.
12. Gunakan REST API untuk data historis.
13. Gunakan WebSocket untuk data realtime.
14. Jangan menampilkan koordinat player ke website publik.
15. Buat dokumentasi setup setiap integrasi penting.
16. Jangan membuat fitur admin sebelum dashboard publik selesai.
17. Jangan melakukan perubahan besar di luar scope task yang sedang dikerjakan.
18. Prioritaskan implementasi yang stabil dan mudah di-debug.

---

# Target Architecture

Implementasikan arsitektur berikut:

```text
Minecraft Bedrock Server
        |
        +-----------------------+
        |                       |
        | Bedrock Script API    | Pterodactyl API
        |                       |
        v                       v
Player Event Collector     Server Telemetry
        |                       |
        +-----------+-----------+
                    |
                    v
             Node.js Backend
                    |
           +--------+--------+
           |                 |
           v                 v
        SQLite           Socket.IO
           |                 |
           +--------+--------+
                    |
                    v
               React App
```

---

# Target Repository Structure

Gunakan struktur monorepo sederhana:

```text
tomodaki-server-dashboard/
│
├── apps/
│   ├── web/
│   │   └── React + Vite
│   │
│   └── api/
│       └── Node.js + Express
│
├── minecraft/
│   └── behavior-pack/
│
├── packages/
│   └── shared/
│
├── prisma/
│
├── docker-compose.yml
├── .env.example
├── README.md
└── TASK.md
```

---

# PHASE 1 — Project Initialization

## TASK 1 — Initialize Monorepo

### Prompt untuk AI Agent

Buat struktur awal project TOMODAKI SERVER Dashboard.

Gunakan:

- npm workspaces
- TypeScript
- React + Vite untuk frontend
- Node.js + Express untuk backend

Buat struktur:

```text
apps/web
apps/api
packages/shared
minecraft/behavior-pack
prisma
```

Tambahkan root scripts minimal:

```text
npm run dev
npm run build
npm run lint
npm run typecheck
```

Buat `.gitignore`.

Buat `.env.example`.

Jangan implementasikan fitur Minecraft atau Pterodactyl pada tahap ini.

### Acceptance Criteria

- `npm install` berhasil.
- Frontend dapat dijalankan.
- Backend dapat dijalankan.
- TypeScript berfungsi pada seluruh workspace.
- Root command dapat menjalankan frontend dan backend.

---

# TASK 2 — Configure Shared Types

### Prompt untuk AI Agent

Buat package `packages/shared` untuk menyimpan type dan interface yang digunakan frontend dan backend.

Minimal buat type berikut:

```ts
ServerStatus
ServerResources
MinecraftServerInfo
OnlinePlayer
PlayerProfile
PlayerStats
PlayerSession
PlayerEvent
LeaderboardEntry
PlayerHistoryPoint
```

Gunakan union type untuk player event:

```ts
type PlayerEventType =
  | "join"
  | "leave"
  | "spawn"
  | "respawn"
  | "death"
  | "player_kill"
  | "mob_kill"
  | "dimension_change";
```

Gunakan union type dimension:

```ts
type MinecraftDimension =
  | "overworld"
  | "nether"
  | "the_end"
  | "unknown";
```

Jangan duplikasi type antara frontend dan backend.

### Acceptance Criteria

- Frontend dapat import type dari package shared.
- Backend dapat import type yang sama.
- Project lolos typecheck.

---

# PHASE 2 — Database

# TASK 3 — Configure Prisma and SQLite

### Prompt untuk AI Agent

Tambahkan Prisma ORM dan SQLite.

Buat database schema untuk menyimpan informasi player dan server.

Minimal buat model:

```text
Player
PlayerSession
PlayerEvent
PlayerStats
ServerSnapshot
```

Model `Player` minimal memiliki:

```text
id
xuid
name
firstJoinedAt
lastSeenAt
online
currentDimension
createdAt
updatedAt
```

`xuid` harus unique jika tersedia.

Model `PlayerSession`:

```text
id
playerId
joinedAt
leftAt
playtimeSeconds
createdAt
```

Model `PlayerEvent`:

```text
id
playerId
type
dimension
targetPlayerId
targetName
mobType
metadata
createdAt
```

Model `PlayerStats`:

```text
playerId
playtimeSeconds
deaths
playerKills
mobKills
joins
```

Model `ServerSnapshot`:

```text
id
onlinePlayers
maxPlayers
cpuPercent
memoryBytes
diskBytes
createdAt
```

Gunakan JSON metadata jika dibutuhkan.

Buat migration pertama.

### Acceptance Criteria

- Prisma client dapat dibuat.
- Migration berhasil.
- SQLite database berhasil dibuat.
- CRUD sederhana dapat dijalankan melalui script test.

---

# TASK 4 — Database Service Layer

### Prompt untuk AI Agent

Buat service layer untuk database.

Jangan melakukan query Prisma langsung dari route Express.

Buat service minimal:

```text
playerService
sessionService
eventService
statsService
serverSnapshotService
```

Implementasikan fungsi:

```text
findOrCreatePlayer
setPlayerOnline
setPlayerOffline
updatePlayerDimension
startPlayerSession
finishPlayerSession
createPlayerEvent
incrementDeath
incrementPlayerKill
incrementMobKill
incrementJoin
getPlayerStats
getLeaderboard
getRecentActivity
```

Pastikan transaksi digunakan jika satu event perlu mengubah beberapa tabel sekaligus.

### Acceptance Criteria

- Logic database tidak berada di route.
- Service memiliki error handling.
- Session join/leave dapat dihitung dengan benar.
- Statistik dapat diincrement dengan aman.

---

# PHASE 3 — Backend Foundation

# TASK 5 — Express API Foundation

### Prompt untuk AI Agent

Bangun struktur backend Express yang production-ready.

Struktur disarankan:

```text
apps/api/src/
├── config/
├── controllers/
├── routes/
├── services/
├── middleware/
├── socket/
├── lib/
├── utils/
└── index.ts
```

Tambahkan:

- CORS
- Helmet
- JSON body parser
- centralized error handler
- request logging
- environment validation
- health endpoint

Endpoint:

```text
GET /api/health
```

Response:

```json
{
  "status": "ok"
}
```

Gunakan library validation seperti Zod.

### Acceptance Criteria

- Backend berjalan tanpa error.
- `/api/health` bekerja.
- `.env` tervalidasi saat startup.
- Error response menggunakan format konsisten.

---

# TASK 6 — Socket.IO Realtime Layer

### Prompt untuk AI Agent

Tambahkan Socket.IO pada backend.

Gunakan event realtime berikut:

```text
server:status
server:resources
player:join
player:leave
player:event
player:dimension
players:update
```

Buat struktur reusable untuk broadcast.

Jangan menghubungkan Minecraft Script API terlebih dahulu.

Buat test endpoint development untuk mensimulasikan event.

Contoh:

```text
POST /api/dev/events
```

Endpoint hanya boleh aktif ketika:

```text
NODE_ENV=development
```

### Acceptance Criteria

- Frontend atau socket test client dapat connect.
- Test event dapat diterima realtime.
- Endpoint development tidak aktif di production.

---

# PHASE 4 — Pterodactyl Integration

# TASK 7 — Pterodactyl API Configuration

### Prompt untuk AI Agent

Implementasikan integrasi Pterodactyl Client API di backend.

Environment variable:

```env
PTERODACTYL_URL=https://pn.rains.my.id/
PTERODACTYL_API_KEY=ptlc_fjlFsqC2tte58AN7ivm3uBxFr1b1PKzi1QzRM3IiRMO
PTERODACTYL_SERVER_ID=736e8d24
```

API key tidak boleh dikirim ke frontend.

Buat `pterodactylService`.

Service harus menangani:

- Authentication
- Timeout
- Retry terbatas
- API errors

Jangan implementasikan tombol start, stop, restart.

Dashboard bersifat read-only.

### Acceptance Criteria

- Backend dapat berkomunikasi dengan Pterodactyl.
- Credential hanya ada di backend.
- Error Pterodactyl tidak menyebabkan backend crash.

---

# TASK 8 — Server Resource Monitoring

### Prompt untuk AI Agent

Gunakan Pterodactyl API untuk mengambil server telemetry.

Ambil minimal:

```text
current state
CPU usage
RAM usage
RAM limit
Disk usage
Disk limit jika tersedia
Network RX/TX jika tersedia
uptime jika tersedia
```

Buat endpoint:

```text
GET /api/server/resources
```

Normalisasi response.

Contoh:

```json
{
  "state": "running",
  "cpuPercent": 18.4,
  "memoryBytes": 1825361100,
  "memoryLimitBytes": 4294967296,
  "diskBytes": 6764573491
}
```

Implementasikan polling backend dengan interval configurable.

Jangan membuat frontend melakukan polling langsung ke Pterodactyl.

Broadcast perubahan melalui Socket.IO.

### Acceptance Criteria

- Resource server tampil melalui REST.
- Resource berubah realtime melalui Socket.IO.
- Polling tidak dilakukan terlalu agresif.
- Error API ditangani.

---

# PHASE 5 — Minecraft Server Ping

# TASK 9 — Bedrock Server Ping

### Prompt untuk AI Agent

Implementasikan Minecraft Bedrock server ping/query dari backend.

Environment:

```env
MINECRAFT_HOST=
MINECRAFT_PORT=19132
```

Ambil data jika tersedia:

```text
online
server name
version
protocol
gamemode
online players
max players
latency/ping
```

Buat service:

```text
minecraftPingService
```

Buat endpoint:

```text
GET /api/server/status
```

Response contoh:

```json
{
  "online": true,
  "name": "TOMODAKI SERVER",
  "version": "1.21.x",
  "gamemode": "Survival",
  "players": {
    "online": 8,
    "max": 20
  },
  "ping": 24
}
```

Jangan anggap player list tersedia melalui ping.

### Acceptance Criteria

- Server online terdeteksi.
- Server offline tidak menghasilkan unhandled error.
- Response tetap memiliki format yang konsisten.

---

# PHASE 6 — Minecraft Bedrock Behavior Pack

# TASK 10 — Create Behavior Pack

### Prompt untuk AI Agent

Buat Minecraft Bedrock Behavior Pack khusus TOMODAKI Server Dashboard.

Folder:

```text
minecraft/behavior-pack/
```

Behavior Pack harus menggunakan Bedrock Script API.

Buat:

```text
manifest.json
scripts/main.js
```

atau TypeScript jika build pipeline diperlukan.

Dokumentasikan cara menginstall Behavior Pack ke Bedrock Dedicated Server.

Behavior Pack tidak boleh mengubah gameplay.

Behavior Pack hanya berfungsi sebagai event collector.

### Acceptance Criteria

- Behavior Pack valid.
- Dapat diaktifkan pada world.
- Script berhasil berjalan saat server start.
- Log startup TOMODAKI collector muncul.

---

# TASK 11 — Capture Player Join and Leave

### Prompt untuk AI Agent

Tambahkan listener Script API untuk:

```text
playerJoin
playerLeave
```

Ketika player join, kirim event:

```json
{
  "type": "join",
  "player": {
    "name": "Rains",
    "xuid": "..."
  },
  "timestamp": 0
}
```

Ketika leave:

```json
{
  "type": "leave",
  "player": {
    "name": "Rains",
    "xuid": "..."
  },
  "timestamp": 0
}
```

Jika XUID tidak tersedia secara aman pada API yang digunakan, buat fallback identity strategy.

Jangan gunakan player name sebagai satu-satunya primary key jika identifier stabil tersedia.

### Acceptance Criteria

- Join terdeteksi.
- Leave terdeteksi.
- Player baru dibuat di database.
- `online` berubah benar.
- PlayerSession dibuat dan ditutup benar.
- Total joins bertambah.

---

# TASK 12 — Capture Spawn and Respawn

### Prompt untuk AI Agent

Tambahkan listener `playerSpawn`.

Bedakan:

```text
initial spawn
respawn
```

Initial spawn setelah join tidak boleh dihitung sebagai death.

Untuk respawn, buat event:

```text
respawn
```

Simpan dimension tempat player spawn.

Broadcast activity realtime.

### Acceptance Criteria

- Spawn pertama terdeteksi.
- Respawn setelah mati terdeteksi.
- Spawn dan respawn tidak tertukar.

---

# TASK 13 — Capture Dimension Changes

### Prompt untuk AI Agent

Implementasikan listener dimension change.

Support:

```text
Overworld
Nether
The End
```

Normalisasi menjadi:

```text
overworld
nether
the_end
```

Ketika player berpindah:

```json
{
  "type": "dimension_change",
  "player": "Rains",
  "from": "overworld",
  "to": "nether"
}
```

Update:

```text
Player.currentDimension
```

Buat activity message seperti:

```text
Rains entered The Nether
```

Jangan kirim koordinat player ke public frontend.

### Acceptance Criteria

- Overworld -> Nether terdeteksi.
- Nether -> Overworld terdeteksi.
- The End terdeteksi.
- Current dimension tetap sinkron.

---

# TASK 14 — Capture Player Death

### Prompt untuk AI Agent

Implementasikan player death detection menggunakan Script API.

Jika entity yang mati merupakan player:

- increment `deaths`
- simpan event `death`
- simpan dimension
- simpan penyebab jika dapat diketahui

Contoh:

```json
{
  "type": "death",
  "player": "Alex",
  "cause": "zombie",
  "dimension": "overworld"
}
```

Buat parser cause yang aman.

Jika cause tidak diketahui gunakan:

```text
unknown
```

### Acceptance Criteria

- Death player tercatat.
- Death count bertambah sekali.
- Event tidak double-count.

---

# TASK 15 — Capture Player Kills

### Prompt untuk AI Agent

Saat player mati, tentukan apakah killer merupakan player.

Jika player A membunuh player B:

- increment `playerKills` milik A
- increment `deaths` milik B
- simpan event `player_kill`

Contoh:

```json
{
  "type": "player_kill",
  "player": "Rains",
  "target": "Steve",
  "dimension": "nether"
}
```

Hindari double counting dengan death listener.

### Acceptance Criteria

- Killer benar.
- Victim benar.
- Kill bertambah sekali.
- Death victim bertambah sekali.

---

# TASK 16 — Capture Mob Kills

### Prompt untuk AI Agent

Implementasikan mob kill tracking.

Jika mob mati dan sumber damage terakhir adalah player:

- increment `mobKills`
- simpan mob type
- simpan dimension
- buat event `mob_kill`

Jangan simpan event untuk entity non-mob yang tidak relevan.

Jika event mob kill terlalu ramai, siapkan konfigurasi:

```env
STORE_MOB_KILL_EVENTS=false
```

Jika false:

- statistic tetap bertambah
- event detail tidak perlu disimpan

### Acceptance Criteria

- Mob kills bertambah.
- Player kill tidak dihitung sebagai mob kill.
- Config store event bekerja.

---

# PHASE 7 — Event Transport

# TASK 17 — Build Secure Minecraft Event Ingestion API

### Prompt untuk AI Agent

Buat endpoint backend untuk menerima event dari Minecraft collector.

Contoh:

```text
POST /api/minecraft/events
```

Gunakan authentication secret.

Environment:

```env
MINECRAFT_EVENT_SECRET=
```

Request wajib memiliki secret/token yang valid.

Implementasikan:

- validation
- rate limit
- timestamp validation
- duplicate protection
- event ID
- structured logging

Jangan membuka endpoint event tanpa autentikasi.

### Acceptance Criteria

- Event valid diterima.
- Event tanpa authentication ditolak.
- Event malformed ditolak.
- Duplicate tidak dihitung dua kali.

---

# TASK 18 — Connect Behavior Pack to Backend

### Prompt untuk AI Agent

Hubungkan Minecraft Behavior Pack event collector ke backend.

Gunakan mekanisme komunikasi yang memang didukung Bedrock Script API/BDS environment yang digunakan.

Jika direct HTTP dari Script API tidak tersedia atau tidak stabil pada environment:

buat fallback architecture menggunakan salah satu metode yang paling stabil:

1. Local event bridge
2. Console/log bridge
3. Companion Node process

Jangan memaksakan API yang tidak didukung.

Dokumentasikan pilihan implementasi.

Tujuannya:

```text
Minecraft event
      ->
collector
      ->
Node backend
      ->
database
      ->
Socket.IO
      ->
React frontend
```

### Acceptance Criteria

- Event join sampai ke database.
- Event leave sampai ke database.
- Dimension change sampai ke database.
- Death sampai ke database.
- Frontend menerima event realtime.

---

# PHASE 8 — Backend Public API

# TASK 19 — Server API

### Prompt untuk AI Agent

Buat endpoint:

```text
GET /api/server
GET /api/server/status
GET /api/server/resources
GET /api/server/history
```

`GET /api/server` harus menggabungkan status Minecraft dan Pterodactyl.

Contoh:

```json
{
  "status": {},
  "resources": {}
}
```

History support query:

```text
?period=24h
?period=7d
```

Batasi jumlah data yang dikirim.

### Acceptance Criteria

- Semua endpoint bekerja.
- Query invalid ditolak.
- Response memiliki type shared.

---

# TASK 20 — Player API

### Prompt untuk AI Agent

Buat endpoint:

```text
GET /api/players
GET /api/players/online
GET /api/players/recent
GET /api/players/:id
GET /api/players/:id/stats
GET /api/players/:id/activity
```

Tambahkan pencarian:

```text
GET /api/players?search=Rains
```

Pagination wajib pada daftar besar.

Jangan expose informasi sensitif.

### Acceptance Criteria

- Online list benar.
- Player profile benar.
- Last seen benar.
- Search bekerja.
- Pagination bekerja.

---

# TASK 21 — Activity API

### Prompt untuk AI Agent

Buat endpoint:

```text
GET /api/activity
```

Support filter:

```text
type
player
from
to
limit
cursor
```

Contoh:

```text
/api/activity?type=death
/api/activity?type=dimension_change
/api/activity?player=Rains
```

Gunakan cursor pagination untuk timeline.

### Acceptance Criteria

- Timeline terbaru berada di atas.
- Filter bekerja.
- Query tervalidasi.

---

# TASK 22 — Leaderboard API

### Prompt untuk AI Agent

Buat:

```text
GET /api/leaderboards
```

Support:

```text
playtime
deaths
playerKills
mobKills
joins
```

Contoh:

```text
/api/leaderboards?sort=playtime&limit=10
```

Jangan menerima arbitrary database sort column.

Gunakan whitelist.

### Acceptance Criteria

- Ranking benar.
- Limit tervalidasi.
- Sort aman.

---

# PHASE 9 — Frontend Foundation

# TASK 23 — Frontend Application Layout

### Prompt untuk AI Agent

Bangun layout utama TOMODAKI SERVER.

Gunakan React + Tailwind.

Navigation:

```text
Overview
Players
Activity
Statistics
```

Gunakan React Router.

Layout harus:

- responsive
- mobile friendly
- dark mode first
- Minecraft-inspired tetapi tidak berlebihan
- tetap modern
- mudah dibaca

Jangan menggunakan asset Minecraft berhak cipta jika tidak diperlukan.

### Acceptance Criteria

- Semua route dapat dibuka.
- Mobile layout tidak overflow.
- Desktop layout rapi.

---

# TASK 24 — Global API Client

### Prompt untuk AI Agent

Buat API client frontend.

Gunakan:

- TanStack Query
- typed API response
- centralized error handling

Environment:

```env
VITE_API_URL=
```

Tambahkan reusable:

```text
query keys
loading state
error state
empty state
```

### Acceptance Criteria

- Component tidak menggunakan raw fetch berulang-ulang.
- API URL configurable.

---

# TASK 25 — Socket.IO Frontend Integration

### Prompt untuk AI Agent

Hubungkan frontend ke Socket.IO backend.

Buat provider atau hook:

```text
useServerSocket
```

Handle:

```text
connect
disconnect
reconnect
```

Realtime event harus meng-update TanStack Query cache.

Jangan membuat duplicate socket connection pada setiap component.

### Acceptance Criteria

- Hanya satu socket utama.
- Reconnect bekerja.
- Player join langsung tampil tanpa reload.

---

# PHASE 10 — Overview Page

# TASK 26 — Server Hero Status

### Prompt untuk AI Agent

Buat komponen overview:

```text
TOMODAKI SERVER
Survival Bedrock Server

SERVER ONLINE
8 / 20 Players
```

Jika offline tampilkan:

```text
SERVER OFFLINE
```

Tambahkan player occupancy progress bar.

Jangan hardcode player count.

### Acceptance Criteria

- Status realtime.
- Player progress realtime.
- Offline state jelas.

---

# TASK 27 — Online Players Component

### Prompt untuk AI Agent

Buat daftar online player.

Tampilkan:

```text
player name
online indicator
current dimension
```

Dimension label:

```text
Overworld
Nether
The End
```

Jangan tampilkan koordinat.

Klik player membuka player profile.

### Acceptance Criteria

- Online player terupdate realtime.
- Dimension berubah realtime.
- Empty state tersedia.

---

# TASK 28 — Server Information Card

### Prompt untuk AI Agent

Tampilkan:

```text
Version
Gamemode
Difficulty
Ping
```

Jika value tidak tersedia tampilkan:

```text
Unknown
```

Jangan tampilkan `undefined` atau `null`.

### Acceptance Criteria

- Data berasal dari backend.
- Offline server ditangani.

---

# TASK 29 — Server Resources Component

### Prompt untuk AI Agent

Tampilkan:

```text
CPU
RAM
Disk
Uptime
```

Gunakan human-readable formatter.

Contoh:

```text
RAM
1.7 GB / 4 GB

Disk
6.3 GB

Uptime
4d 17h
```

Buat progress bar untuk RAM jika limit tersedia.

### Acceptance Criteria

- Byte formatting benar.
- Resource update realtime.

---

# TASK 30 — Recent Activity Preview

### Prompt untuk AI Agent

Tambahkan Recent Activity pada Overview.

Tampilkan maksimal 10 event terbaru.

Format contoh:

```text
19:42 Steve entered The Nether
19:39 Alex was slain by Zombie
19:35 Rains joined the server
```

Gunakan icon berbeda untuk:

```text
join
leave
death
kill
dimension
respawn
```

Klik "View all" membuka `/activity`.

### Acceptance Criteria

- Realtime activity muncul.
- Timestamp menggunakan timezone browser.

---

# PHASE 11 — Players Page

# TASK 31 — Player Directory

### Prompt untuk AI Agent

Buat halaman `/players`.

Features:

- search player
- filter online/offline
- sort
- pagination

Player card:

```text
name
status
dimension
playtime
last seen
```

### Acceptance Criteria

- Search bekerja.
- Pagination tidak kehilangan filter.
- Responsive.

---

# TASK 32 — Player Profile Page

### Prompt untuk AI Agent

Buat route:

```text
/players/:id
```

Tampilkan:

```text
Name
Online status
Current dimension
Playtime
Deaths
Player kills
Mob kills
Joins
First joined
Last seen
```

Tambahkan recent activity player.

Jangan tampilkan XUID secara publik.

### Acceptance Criteria

- Data benar.
- Unknown player menghasilkan 404 UI.

---

# PHASE 12 — Activity Page

# TASK 33 — Full Activity Timeline

### Prompt untuk AI Agent

Buat `/activity`.

Tambahkan filter:

```text
All
Join / Leave
Deaths
Kills
Dimension
Spawn / Respawn
```

Support infinite scroll atau Load More.

Gunakan cursor pagination dari backend.

Activity baru dari Socket.IO harus dapat masuk di bagian atas timeline.

### Acceptance Criteria

- Filter tidak reload seluruh app.
- Activity realtime masuk dengan benar.
- Duplicate event tidak muncul.

---

# PHASE 13 — Statistics

# TASK 34 — Leaderboards

### Prompt untuk AI Agent

Buat `/statistics`.

Tampilkan leaderboard:

```text
Most Active
Most Deaths
Most Player Kills
Most Mob Kills
Most Joins
```

Minimal top 10.

Player dapat diklik.

### Acceptance Criteria

- Ranking berasal dari API.
- Ties ditangani konsisten.

---

# TASK 35 — Player History Chart

### Prompt untuk AI Agent

Gunakan Recharts.

Tampilkan histori online player:

```text
Last 24 Hours
Last 7 Days
```

Data dari `ServerSnapshot`.

Tambahkan summary:

```text
Peak Players
Unique Players Today
Total Playtime Today
Average Online
```

Jika metric tertentu belum memiliki data yang cukup, tampilkan unavailable state dengan jelas.

### Acceptance Criteria

- Chart responsive.
- Tidak crash jika data kosong.
- Time range dapat diganti.

---

# PHASE 14 — Data Reliability

# TASK 36 — Recover Online State After Backend Restart

### Prompt untuk AI Agent

Tangani kasus backend restart ketika Minecraft server masih berjalan.

Masalah:

database mungkin masih menandai player sebagai online.

Buat synchronization strategy.

Possible approach:

- collector heartbeat
- active player snapshot
- reconciliation job

Saat backend startup, jangan langsung percaya field `online` lama.

Pastikan stale player dapat otomatis ditandai offline.

### Acceptance Criteria

- Restart backend tidak membuat ghost online players permanen.

---

# TASK 37 — Handle Minecraft Server Restart

### Prompt untuk AI Agent

Ketika Minecraft server restart:

- tutup stale sessions
- tandai player offline
- catat server state
- tunggu event join baru

Pastikan playtime session tidak menjadi tidak terbatas.

### Acceptance Criteria

- Sessions konsisten setelah server restart.
- Tidak ada player online palsu.

---

# TASK 38 — Event Deduplication

### Prompt untuk AI Agent

Tambahkan unique event ID untuk event collector.

Backend harus menyimpan processed event ID atau menggunakan idempotency strategy.

Tujuan:

event retry tidak menyebabkan:

```text
double death
double kill
double join
```

### Acceptance Criteria

- Event yang sama dikirim dua kali hanya diproses sekali.

---

# PHASE 15 — Security

# TASK 39 — API Security

### Prompt untuk AI Agent

Audit keamanan backend.

Tambahkan:

- Helmet
- Rate limit
- Request size limit
- Zod validation
- Secure CORS
- Environment validation
- No secrets in logs

Pisahkan:

```text
public API
internal Minecraft event API
```

Internal endpoint harus menggunakan token.

### Acceptance Criteria

- Secret tidak muncul di frontend.
- Internal endpoint terlindungi.

---

# TASK 40 — Privacy Review

### Prompt untuk AI Agent

Pastikan public API tidak mengekspos:

- XUID
- IP player
- player coordinates
- API credentials
- internal server paths
- Pterodactyl token

Public player profile hanya menampilkan data gameplay yang diperlukan dashboard.

### Acceptance Criteria

- Tidak ada informasi sensitif di public response.

---

# PHASE 16 — Testing

# TASK 41 — Backend Tests

### Prompt untuk AI Agent

Tambahkan automated test untuk logic penting.

Test minimal:

```text
join creates session
leave closes session
playtime calculation
death increment
player kill increment
mob kill increment
dimension change
event deduplication
leaderboard
```

Gunakan test database terpisah.

### Acceptance Criteria

- Test dapat dijalankan dengan satu command.
- Semua critical logic memiliki test.

---

# TASK 42 — Frontend Tests

### Prompt untuk AI Agent

Tambahkan test frontend untuk:

```text
server online state
server offline state
online players
empty activity
player profile
leaderboard
```

Test loading dan error state.

### Acceptance Criteria

- Main page tidak bergantung pada live API untuk test.

---

# TASK 43 — End-to-End Test

### Prompt untuk AI Agent

Buat test workflow menggunakan simulated Minecraft events:

```text
Rains joins
Rains spawns Overworld
Rains enters Nether
Rains kills Zombie
Rains dies
Rains respawns Overworld
Rains leaves
```

Verifikasi:

```text
player profile
stats
session
activity timeline
dimension
online status
```

### Acceptance Criteria

- Seluruh lifecycle menghasilkan data yang konsisten.

---

# PHASE 17 — Deployment

# TASK 44 — Production Build

### Prompt untuk AI Agent

Siapkan production build frontend dan backend.

Pastikan:

```text
npm run build
```

berhasil dari root.

Tidak boleh ada TypeScript error.

### Acceptance Criteria

- Frontend build berhasil.
- Backend build berhasil.

---

# TASK 45 — Docker Setup

### Prompt untuk AI Agent

Buat Dockerfile untuk:

```text
apps/web
apps/api
```

Buat `docker-compose.yml`.

SQLite database harus berada pada persistent volume.

Jangan bake `.env` ke image.

### Acceptance Criteria

- `docker compose up -d` menjalankan app.
- Database persisten setelah container restart.

---

# TASK 46 — Nginx Reverse Proxy

### Prompt untuk AI Agent

Konfigurasikan Nginx.

Contoh:

```text
tomodaki.example.com
```

Route:

```text
/       -> frontend
/api    -> backend
/socket.io -> backend
```

Pastikan WebSocket proxy headers benar.

### Acceptance Criteria

- Frontend dapat diakses domain.
- REST API bekerja.
- Socket.IO realtime bekerja.

---

# TASK 47 — HTTPS

### Prompt untuk AI Agent

Tambahkan HTTPS.

Gunakan salah satu:

```text
Let's Encrypt
Cloudflare
```

Redirect HTTP ke HTTPS.

Pastikan Socket.IO menggunakan secure connection saat production.

### Acceptance Criteria

- HTTPS valid.
- Tidak ada mixed content.

---

# PHASE 18 — Monitoring and Maintenance

# TASK 48 — Application Logging

### Prompt untuk AI Agent

Implementasikan structured logging backend.

Log:

```text
startup
shutdown
Pterodactyl error
Minecraft collector error
database error
socket connection
event ingestion failure
```

Jangan log secret.

Tambahkan log rotation jika disimpan ke file.

### Acceptance Criteria

- Production logs dapat digunakan untuk debugging.

---

# TASK 49 — Health Monitoring

### Prompt untuk AI Agent

Perluas:

```text
GET /api/health
```

Tambahkan status:

```text
database
pterodactyl
minecraft ping
event collector
```

Contoh:

```json
{
  "status": "ok",
  "services": {
    "database": "ok",
    "pterodactyl": "ok",
    "minecraft": "online",
    "collector": "ok"
  }
}
```

Jangan expose error internal sensitif.

### Acceptance Criteria

- Health endpoint berguna untuk monitoring.

---

# PHASE 19 — Documentation

# TASK 50 — README

### Prompt untuk AI Agent

Buat README lengkap.

README harus menjelaskan:

1. Project overview
2. Architecture
3. Requirements
4. Local development
5. Environment variables
6. Database migration
7. Behavior Pack installation
8. Pterodactyl configuration
9. Production deployment
10. Backup database
11. Troubleshooting

Jangan memasukkan credential sebenarnya.

### Acceptance Criteria

Developer baru dapat menjalankan project hanya dengan README.

---

# Final Public Dashboard

Target halaman Overview:

```text
TOMODAKI SERVER
Survival Bedrock Server

🟢 SERVER ONLINE

Players
████████░░░░░░░░░░░░
8 / 20

ONLINE PLAYERS
─────────────────────────
🟢 Rains       Overworld
🟢 Steve       Nether
🟢 Alex        Overworld
🟢 Notch       The End
─────────────────────────

SERVER INFORMATION
Version        1.21.x
Gamemode       Survival
Difficulty     Hard
Ping           24 ms

SERVER RESOURCES
CPU            18%
RAM            1.7 / 4 GB
Disk           6.3 GB
Uptime         4d 17h

LIVE ACTIVITY

19:42  Steve entered The Nether
19:39  Alex was slain by Zombie
19:35  Rains joined the server
19:35  Rains spawned in Overworld
19:27  Notch killed Steve
19:21  Alex entered The End
19:17  Player123 left the server
```

Target player profile:

```text
Rains

Status
Online

Dimension
Overworld

Playtime
37h 12m

Deaths
23

Player Kills
7

Mob Kills
1,284

Joins
42

First Joined
12 Aug 2026

Last Seen
Online
```

Target leaderboard:

```text
MOST DEATHS

1. Steve   51
2. Alex    34
3. Rains   23

MOST ACTIVE

1. Rains   37h 12m
2. Steve   29h 04m
3. Alex    18h 51m

MOST PLAYER KILLS

1. Steve   18
2. Rains    7
3. Alex     4

MOST MOB KILLS

1. Rains   1,284
2. Alex      931
3. Steve     723
```

---

# Definition of Done

Project dianggap selesai jika:

- Website dapat mengetahui Minecraft server online/offline.
- Player count dapat tampil.
- Online player dapat tampil.
- Current dimension player dapat tampil.
- Join/leave terdeteksi.
- Spawn/respawn terdeteksi.
- Dimension change terdeteksi.
- Death terdeteksi.
- Player kill terdeteksi.
- Mob kill terdeteksi.
- Playtime tersimpan.
- Player statistics benar.
- Leaderboard bekerja.
- Live activity bekerja realtime.
- Pterodactyl CPU/RAM/Disk dapat tampil.
- History player count dapat ditampilkan.
- Backend restart tidak menyebabkan ghost player.
- Server restart tidak merusak session.
- Public API tidak membocorkan secret atau informasi sensitif.
- Project dapat dijalankan di VPS dengan dokumentasi yang tersedia.

---

# Suggested Execution Order

Jalankan task dalam urutan:

```text
1-6
Database + backend foundation

7-9
Pterodactyl + Minecraft server telemetry

10-18
Minecraft Behavior Pack + event collector

19-22
Public backend API

23-35
Frontend dashboard

36-40
Reliability + security

41-43
Testing

44-49
Deployment + monitoring

50
Documentation
```

Jangan mencoba mengerjakan seluruh 50 task sekaligus.

Idealnya berikan AI Agent **satu TASK pada satu waktu**.

Contoh:

```text
Baca TASK.md.

Kerjakan hanya TASK 1 — Initialize Monorepo.

Ikuti seluruh General Development Rules dan Acceptance Criteria.

Jangan mengerjakan TASK 2 atau task setelahnya.

Setelah selesai:
1. jelaskan apa yang dibuat,
2. sebutkan file yang berubah,
3. jalankan test/build yang relevan,
4. laporkan error jika ada,
5. tunggu instruksi berikutnya.
```

Setelah TASK 1 selesai:

```text
Baca TASK.md dan kondisi repository saat ini.

Verifikasi TASK 1 telah selesai.

Sekarang kerjakan hanya TASK 2.

Jangan mengubah fitur di luar scope TASK 2.

Jalankan typecheck setelah selesai.
```

Gunakan pola yang sama sampai seluruh project selesai.
