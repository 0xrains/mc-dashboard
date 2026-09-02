# Plan: Persist Gamemode/Difficulty/Cheat/Version — Tetap Tampil Saat Server Offline

## Konteks & Akar Masalah

Permintaan user:
1. **ServerInfoCard** — gamemode, difficulty, cheat mode tetap diketahui user yang BARU membuka web saat server offline (bukan hanya tab yang sudah lama terbuka).
2. **ServerHeroStatus** — versi server tetap tampil saat offline.

Akar masalah ada di backend:
- `pingServer()` (`backend/src/services/minecraftPingService.js:100-111`) path offline mengirim `version: null`, `gamemode: null`, `difficulty: null`; hanya `allowCheats` dari config in-memory.
- `serverConfigService.js` menyimpan config companion **in-memory** (`state` object) — hilang saat backend restart, dan tidak pernah menyimpan `version`.
- `ServerHeroStatus.tsx:79-84` hanya merender chip versi jika `status.version` truthy → offline = hilang.
- `ServerInfoCard.tsx` `lastKnown` ref hanya hidup selama tab terbuka → tidak membantu user baru.

## Keputusan Desain

- Persist di **DB (Prisma/SQLite)** dengan model single-row `ServerConfig`, bukan localStorage (gagal untuk user yang baru pertama membuka web) atau file JSON (stack sudah memakai Prisma + 4 migrasi existing).
- `version` (dan `protocol`? → tidak, tidak diminta) disimpan saat ping ONLINE berhasil; `gamemode/difficulty/allowCheats` di-upsert saat companion POST `/api/minecraft/server-info`.
- Path offline `pingServer()` mengisi semua field dari config persisten.
- Frontend `ServerHeroStatus` & `ServerInfoCard` TIDAK perlu diubah logika render (chip/list sudah kondisional terhadap nilai); opsional hapus `lastKnown` ref di ServerInfoCard karena kini redundan — DIHAPUS agar tidak menyesatkan.
- Mock API tidak berubah (selalu mengirim semua field).

## Perubahan

### 1. Backend — `backend/prisma/schema.prisma`
Tambah model (setelah `ProcessedEvent`):
```prisma
// -----------------------------------------------------------------------------
// ServerConfig — konfigurasi & versi server terakhir (persist, single row id=1)
// -----------------------------------------------------------------------------
model ServerConfig {
  id          Int      @id @default(1)
  gamemode    String?
  difficulty  String?
  allowCheats Boolean?
  version     String?
  updatedAt   DateTime @updatedAt
}
```

### 2. Migrasi
Jalankan dari `backend/`: `npx prisma migrate dev --name add_server_config` (membuat tabel; SQLite dev sudah ada). Tidak ada seed wajib — service memakai upsert.

### 3. Backend — `backend/src/services/serverConfigService.js`
Refactor menjadi persisten + in-memory cache:
- Tambah `version` ke state.
- `ensureLoaded()`: sekali per proses, baca `prisma.serverConfig.findUnique({ where: { id: 1 } })` → isi state; flag `loaded = true`.
- `getServerConfig()` → `async`; `await ensureLoaded(); return state;`
- `updateServerConfig(input)` (dari companion): merge seperti sekarang + persist via `prisma.serverConfig.upsert({ where: { id: 1 }, update: { gamemode, difficulty, allowCheats }, create: { id: 1, ... } })` (field `version` tidak diubah oleh endpoint ini).
- Fungsi baru `updateServerVersion(version)`: jika `version` valid (non-null, bukan "Unknown") dan berbeda dari state → set state + upsert ke DB.
- `normalizeDifficulty` tetap.
- Import `prisma` dari `../lib/prisma.js`.
- Catatan: jika DB gagal (mis. tabel belum dimigrasi), log warning dan lanjutkan dengan in-memory agar perilaku tidak lebih buruk dari sekarang (try/catch di upsert/ensureLoaded).

### 4. Backend — `backend/src/services/minecraftPingService.js`
- `pingServer()`: `const serverConfig = await getServerConfig();` (kini async).
- Offline path: bangun dari config persisten:
  ```js
  const offline = (cfg) => ({
      online: false,
      name: null,
      version: cfg.version,
      protocol: null,
      gamemode: cfg.gamemode,
      difficulty: cfg.difficulty,
      allowCheats: cfg.allowCheats,
      players: { online: 0, max: 0 },
      ping: null,
      lastCheckedAt: new Date().toISOString(),
  });
  // ...
  catch { return offline(serverConfig); }
  ```
- Path online: setelah parse, persist versi bila berubah:
  ```js
  if (info.version && info.version !== "Unknown" && info.version !== serverConfig.version) {
      await updateServerVersion(info.version);
  }
  ```
  (import `updateServerVersion`.)

### 5. Frontend — `frontend/src/components/overview/ServerInfoCard.tsx`
Hapus mekanisme `lastKnown` (useRef/useEffect) yang kini redundan — nilai terakhir datang dari backend:
```tsx
const gamemode = status?.gamemode ?? null;
const difficulty = status?.difficulty ?? null;
const cheatMode = status?.allowCheats ?? null;
```
(`useEffect, useRef` import dibersihkan bila tak terpakai.)

### 6. Frontend — `frontend/src/components/overview/ServerHeroStatus.tsx`
Tidak ada perubahan perilaku; chip versi otomatis tampil saat offline karena `status.version` kini terisi dari config persisten.

## Out of Scope
- Menyimpan `protocol`/`name` persisten (tidak diminta).
- Menambah indikator visual "nilai terakhir/last known" di UI.
- Perubahan companion/behavior-pack.

## Validasi
1. `npx prisma migrate dev --name add_server_config` sukses + `prisma generate`.
2. Backend: `node --check` pada 2 service yang diedit.
3. Uji fungsional (manual/script):
   - Backend jalan + server online → `/api/server/status` mengisi `version/gamemode/difficulty/allowCheats`.
   - Matikan server Minecraft (atau MINECRAFT_HOST disalahkan) → `/api/server/status` offline TETAP mengirim nilai terakhir.
   - Restart backend (tanpa server MC) → nilai terakhir MASIH terkirim (persist di DB, bukan in-memory).
   - POST `/api/minecraft/server-info` payload baru → config ter-update & persist.
4. Frontend: `npm run build` (tsc + vite) di `frontend/`.
5. Visual: buka web saat offline di browser fresh → ServerInfoCard menampilkan gamemode/difficulty/cheat terakhir; ServerHeroStatus menampilkan chip versi.

## Risiko / Catatan
- Kegagalan DB pada path config → fallback in-memory (perilaku tidak lebih buruk dari sekarang), log warning.
- `version` tersimpan hanya setelah minimal satu ping sukses — jika backend baru & server belum pernah online sejak fitur ini, nilai tetap "Unknown" seperti kondisi sekarang (bukan regresi).
- Migrasi menambah tabel baru; tidak menyentuh tabel existing — aman untuk data lama.
