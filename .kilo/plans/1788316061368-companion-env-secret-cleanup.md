# Plan: Companion — Pindahkan Semua Env ke `.env` + Rotasi EVENT_SECRET

## Tujuan

`BACKEND_URL`, `EVENT_SECRET`, dan `LOG_FILE` (serta seluruh env lain) hanya ditulis di
`minecraft/companion/.env` — tidak ada lagi nilai sensitif/hardcoded di
`ecosystem.config.js` maupun fallback default di `index.js`. Sekalian rotasi
`EVENT_SECRET` karena nilai lamanya sudah terekspos di riwayat git
(`ecosystem.config.js` dan `index.js` keduanya git-tracked, commit `b7811fe`–`5ac5d5a`).

## Keputusan (dikonfirmasi user)

1. **Rotasi secret** — generate secret baru 32-byte hex; secret lama dianggap compromised.
2. **Env block `ecosystem.config.js` dikosongkan total** — hanya opsi PM2 murni
   (`name`, `script`, `cwd`, `autorestart`, `max_restarts`, `restart_delay`).
   Semua nilai (termasuk `OWNER_XUIDS` dan path Pterodactyl) hidup di `.env` saja.
   `OWNER_XUIDS` ditambahkan ke `.env` (saat ini hanya ada di ecosystem).

## Dasar yang sudah diverifikasi

- `index.js:44` — `loadDotEnv()` tidak menimpa env yang sudah ada; jika env block
  PM2 dihapus, `.env` otomatis terbaca. Mekanisme sudah ada, tinggal hapus nilai.
- `.env` companion sudah berisi ketiga nilai + path; tinggal update secret & tambah `OWNER_XUIDS`.
- `.gitignore` sudah meng-ignore `.env` (file `.env` companion tidak tracked — diverifikasi via `git ls-files`).
- `.env.example` companion sudah punya `OWNER_XUIDS` — tidak perlu diubah.

## Perubahan File (repo lokal)

### 1. `minecraft/companion/ecosystem.config.js`
- Hapus seluruh blok `env: { ... }`.
- Sisakan opsi PM2 murni + komentar pendek: semua konfigurasi dibaca dari
  `.env` di folder yang sama; gunakan `pm2 delete` lalu `pm2 start` setelah ubah `.env`.

### 2. `minecraft/companion/index.js`
- Line 53–55: hapus fallback hardcoded.
  - `BACKEND_URL`: wajib dari env → jika kosong, `log` error jelas + `process.exit(1)` (fail-fast, karena tanpa URL companion tidak berfungsi sama sekali).
  - `EVENT_SECRET`: tanpa fallback; pertahankan perilaku existing — warn di startup
    (line 393–397) jika kosong, tanpa exit (backend juga opsional di sisi `env.js`).
- Jangan ubah perilaku lain (queue, retry, tail, server-info, permissions).

### 3. `minecraft/companion/.env` (lokal, tidak ter-commit)
- Generate secret baru, mis. `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
- `EVENT_SECRET=<secret-baru>`.
- Tambah `OWNER_XUIDS=2535438742660719` (nilai dari ecosystem lama).

### 4. `minecraft/companion/README.md`
- Bagian "B. PM2 ecosystem.config.js": rewrite — ecosystem tidak lagi membawa env;
  semua konfigurasi via `.env`; catat gotcha PM2 (lihat Rollout di bawah).
- Bagian "Konfigurasi" intro: `.env` adalah single source of truth; env proses
  (export/PM2) tetap bisa menimpa jika sengaja diset.

### 5. Rotasi di VPS (langkah operasional untuk user — bukan perubahan repo)
- VPS A (backend): update `MINECRAFT_EVENT_SECRET` di `.env` backend → restart backend.
- VPS B (companion): taruh `.env` baru (secret baru) → restart PM2 dengan cara yang benar (lihat Rollout).

## Rollout / Migrasi (VPS B — penting)

`pm2 restart` memakai environment LAMA yang ter-cache saat `pm2 save`. Setelah env
block dihapus dari ecosystem, wajib:

```bash
pm2 delete tomodaki-companion
pm2 start ecosystem.config.js
pm2 save
pm2 logs tomodaki-companion
```

Urutan aman rotasi: deploy backend (VPS A) dengan secret baru dulu → lalu update
companion (VPS B). Companion lama akan sementara ditolak 401 sampai secret barunya
aktif — retry queue menangani jeda ini (MAX_RETRIES 5 × backoff; event di-queue).

## Risks

- Secret lama tetap ada di riwayat git — rotasi membuatnya tidak berguna; rewrite
  riwayat (git filter-repo) dianggap out of scope.
- Lupa `pm2 delete` sebelum `pm2 start` → env lama masih menimpa `.env` (gejala:
  log masih menunjukkan URL/secret lama).
- `BACKEND_URL` kosong sekarang fail-fast → pastikan `.env` ter-deploy sebelum start.

## Validation

1. `node -e "require('./minecraft/companion/ecosystem.config.js')"` — ecosystem valid & tanpa env sensitif.
2. Di folder `minecraft/companion`: jalankan `node index.js` — startup log menunjukkan
   `Backend: https://mcapi.rains.my.id/...`, `Mode: file`, dan TIDAK ada warn secret kosong.
3. Sementara rename `.env` → `node index.js` harus exit dengan error jelas soal `BACKEND_URL` (fail-fast).
4. `git grep -n "965e90f0\|736e8d24\|2535438742660719"` pada file tracked → tidak ada lagi
   kecuali di `.env.example` bila berisi placeholder (harus kosong/placeholder).
5. Setelah rotasi di kedua VPS: player join → log `OK .../events (attempt 1)` dan
   server info terkirim (log `Server info terkirim`), dashboard tetap menampilkan data.
