# Plan: World Day (via behavior pack) + Hapus Days Played

## Konteks & Temuan

- **Behavior pack** (`minecraft/behavior-pack/scripts/main.js`) mengirim event via console bridge `TOMODAKI_EVENT` → companion → backend. `@minecraft/server` 2.9.0 menyediakan `world.getDay()` (hari in-game, 0-based; berubah ~tiap 20 menit real time).
- **Companion** (`minecraft/companion/index.js`) meneruskan SEMUA event ber-prefix tanpa filter tipe; guard enrichment (`event.player &&`) aman untuk event tanpa player → **tidak perlu perubahan companion**.
- **Backend**: event masuk melalui `minecraftEventController` (schema zod). Schema saat ini enum tipe 10 item dan `player` WAJIB (objek dengan `name`). Event `world_day` TIDAK punya player → perlu enum baru + `player` opsional (dengan refine agar tipe selain `world_day` tetap wajib player).
- **Persist**: `serverConfigService.js` sudah punya pola persist DB (single-row `ServerConfig` id=1, migrasi `add_server_config` sudah ada). Tambahkan `worldDay Int?` → `updateWorldDay()`. `pingServer()` (online & offline) membaca dari config → nilai tampil walau offline/restart.
- **Frontend**: `ServerStatus` di `frontend/src/types/shared.ts` perlu `worldDay`. Chip World Day diletakkan di baris **Quick chips** (`ServerHeroStatus.tsx:77-85`) berdampingan dengan chip versi — satu grup metadata server; ikon `calendar` sudah tersedia di `icons.tsx:208`.
- **Hapus Days Played**: `PlayerProfilePage.tsx:171` (`StatItem label="Days Played"`) dihapus.

## Perubahan

### 1. Behavior pack — `minecraft/behavior-pack/scripts/main.js`
Tambah emitter `world_day` (pola polling + change-detection seperti `watchXP`):
```js
// World Day — world.getDay() (hari in-game, 0-based). Polling + kirim saat berubah.
let lastWorldDay = null;

function watchWorldDay() {
  const day = world.getDay();
  if (day === lastWorldDay) return;
  lastWorldDay = day;
  const payload = {
    id: `${Date.now()}-${++sequence}`,
    type: "world_day",
    day,
    timestamp: Date.now(),
  };
  sendEvent(payload);
  console.log(`[TOMODAKI] world_day: ${day}`);
}
```
Catatan: `sequence` sudah ada di `events.js`; tapi `buildEvent` mewajibkan player → bangun objek manual (seperti di atas). Kirim sekali di tick pertama (`system.run`) agar backend segera mendapat nilai tanpa menunggu pergantian hari, lalu poll `system.runInterval(() => watchWorldDay(), 100)` (~5 detik; kirim hanya saat berubah).

### 2. Backend — `backend/prisma/schema.prisma`
Tambah field di model `ServerConfig`:
```prisma
model ServerConfig {
  id          Int      @id @default(1)
  gamemode    String?
  difficulty  String?
  allowCheats Boolean?
  version     String?
  worldDay    Int?
  updatedAt   DateTime @updatedAt
}
```
Jalankan dari `backend/`: `npx prisma migrate dev --name add_world_day`.

### 3. Backend — `backend/src/services/serverConfigService.js`
- Tambah `worldDay: null` ke `state`; isi saat `ensureLoaded()` (`row.worldDay ?? null`).
- Tambah `updateWorldDay(day)` — set state + upsert ke DB (pola sama dengan `updateServerVersion`); abaikan nilai `<= 0`? Tidak — `world.getDay()` bisa 0 (hari pertama). Simpan apa adanya (`Number.isInteger` guard).

### 4. Backend — `backend/src/controllers/minecraftEventController.js`
- Tambah `"world_day"` ke `z.enum([...])`.
- Jadikan `player` opsional + tambah field `day`:
```js
player: z.object({ name: z.string().min(1), xuid: ..., role: ... }).optional(),
day: z.number().int().min(0).optional(),
```
- Tambah refine: tipe selain `world_day` wajib punya `player.name`.
- Saat membangun event object: `player: data.player ? { name: data.player.name, ... } : null`.

### 5. Backend — `backend/src/services/collectorService.js`
Tambah case di `processCollectorEvent`:
```js
case "world_day": {
  await updateWorldDay(event.day);
  break;
}
```
(import `updateWorldDay` dari `serverConfigService.js`.) Tanpa resolvePlayer/broadcast — nilai terambil oleh polling `/server/status` berikutnya.

### 6. Backend — `backend/src/services/minecraftPingService.js`
`pingServer()`: sertakan `worldDay: serverConfig.worldDay` di objek path **online** maupun **offline** (persist → tampil walau offline).

### 7. Frontend — `frontend/src/types/shared.ts`
Tambah field ke `ServerStatus`:
```ts
worldDay: number | null;
```

### 8. Frontend — `frontend/src/components/overview/ServerHeroStatus.tsx`
Di baris Quick chips (setelah chip versi), tambah chip World Day:
```tsx
{status.worldDay != null && (
  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] px-3 py-1.5 font-semibold text-slate-300 ring-1 ring-inset ring-white/[0.08]">
    <Icon name="calendar" className="h-3.5 w-3.5 text-gold-400" />
    Day {status.worldDay}
  </span>
)}
```
**Rekomendasi letak:** berdampingan dengan chip versi di baris Quick chips (line 77-85), bukan di panel occupancy kanan — chip versi & world day adalah metadata server yang alami dikelompokkan; panel kanan hanya untuk player count.

### 9. Frontend — `frontend/src/pages/PlayerProfilePage.tsx`
Hapus `StatItem label="Days Played"` (line 171). Variabel `daysPlayed` (line 75-78) jadi tak terpakai → hapus juga.

### 10. Dev parity — `frontend/scripts/mock-api.mjs`
Endpoint `/api/server/status` (line 72-78): tambah `worldDay: 120`.

## Out of Scope
- Perubahan companion (tidak perlu).
- Realtime socket untuk world_day (cukup polling status; `statusTick` sudah broadcast `serverStatus` berkala).

## Validasi
1. Backend: `npx prisma migrate dev --name add_world_day` sukses + `prisma generate`; `node --check` pada controller/service yang diedit.
2. Uji: kirim payload `{"type":"world_day","day":3}` ke `/api/minecraft/events` (dengan secret) → cek `GET /api/server/status` memuat `worldDay: 3`; restart backend → nilai tetap (persist).
3. Frontend: `npm run build` (tsc + vite) di `frontend/`.
4. Visual: chip "Day N" tampil di ServerHeroStatus; "Days Played" hilang dari profil player.

## Risiko / Catatan
- `world.getDay()` 0-based — "Day 0" adalah hari pertama. Jika ingin tampilan "Day 1" untuk hari pertama, tambahkan `+1` di chip (keputusan display; plan default memakai nilai raw).
- Behavior pack harus di-upload ulang ke server Minecraft agar `world_day` terkirim.
- Event `world_day` tanpa player: pastikan controller & collectorService tidak mengakses `event.player` untuk tipe ini.
