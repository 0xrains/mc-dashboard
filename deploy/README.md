# Deployment — aaPanel (Split-VPS)

Panduan deploy TOMODAKI SERVER Dashboard pada arsitektur **split-VPS**:

```
VPS A (aaPanel) — dashboard
  ├─ Nginx : frontend static + proxy /api + /socket.io (WebSocket) + HTTPS
  └─ Node backend (PM2) + SQLite (prisma/dev.db)

VPS B (Minecraft)
  ├─ Bedrock Server + Behavior Pack collector
  └─ Companion log bridge → forward event ke VPS A
```

## Prasyarat

- **VPS A**: aaPanel terinstall, Node.js >= 18 (via aaPanel → App Store → Node.js),
  domain sudah diarahkan (A record) ke IP VPS A.
- **VPS B**: Bedrock Dedicated Server (bisa dikelola Pterodactyl), Node.js >= 18
  (untuk companion), Behavior Pack terpasang.
- Koneksi jaringan:
  - VPS A → VPS B : **UDP `<port>`** (default 19132, milikmu 9999) untuk ping status.
  - VPS B → VPS A : **HTTPS (443)** untuk pengiriman event.

---

## Langkah 1 — Build di VPS A

```bash
# Salin project ke VPS A (git clone / rsync, JANGAN sertakan node_modules & .env)
cd /www/wwwroot/tomodaki/backend

npm ci                                  # install + prisma generate (postinstall)
npx prisma migrate deploy               # hanya jika ada migrasi baru / DB baru
```

> `npm ci` menjalankan `postinstall` (prisma generate) otomatis. Backend plain JS — **tidak perlu build**.

## Langkah 2 — Konfigurasi `.env` produksi (VPS A)

```env
NODE_ENV=production
PORT=3001
DATABASE_URL="file:./dev.db"

# Frontend & API same-origin → VITE_API_URL dikosongkan saat build (lihat Langkah 3)
CORS_ORIGIN="https://tomodaki.example.com"

# Pterodactyl (jika panel di server lain)
PTERODACTYL_URL=https://pn.rains.my.id
PTERODACTYL_API_KEY=...   # hanya di .env, jangan di-commit
PTERODACTYL_SERVER_ID=...

SERVER_POLL_INTERVAL_MS=15000        # Pterodactyl (jangan terlalu agresif)
MINECRAFT_POLL_INTERVAL_MS=5000      # ping Minecraft (UDP ringan)

# Minecraft server di VPS B
MINECRAFT_HOST=mc.rains.my.id
MINECRAFT_PORT=9999

STORE_MOB_KILL_EVENTS=true

# Secret event — WAJIB sama dengan BACKEND_SECRET di transport.js &
# EVENT_SECRET di companion (VPS B)
MINECRAFT_EVENT_SECRET=<random-hex-64>

EVENT_RATE_LIMIT=300
PUBLIC_RATE_LIMIT=300

# 1 proxy (Nginx) di depan backend
TRUST_PROXY=1
```

## Langkah 3 — Build frontend dengan URL same-origin

Frontend dan API di-serve dari domain yang sama (via Nginx), jadi gunakan
relative URL (tanpa `VITE_API_URL`):

```bash
cd /www/wwwroot/tomodaki/frontend
rm -f .env                       # hapus .env dev (agar VITE_API_URL kosong)
npm ci
npm run build                    # build frontend → frontend/dist
```

> Jika ingin frontend memanggil API absolut, set `VITE_API_URL=https://tomodaki.example.com`
> di `frontend/.env` sebelum build.

## Langkah 4 — Jalankan backend dengan PM2

```bash
cd /www/wwwroot/tomodaki

# PM2 (pastikan Node dari aaPanel aktif)
# Backend plain JS — jalan langsung dari source (tidak perlu build).
pm2 start /www/wwwroot/tomodaki/backend/src/index.js --name tomodaki-api --cwd /www/wwwroot/tomodaki/backend
pm2 save
pm2 startup                      # auto-restart saat reboot
# Saat source backend diubah, cukup restart: pm2 restart tomodaki-api
# (atau pakai watch: pm2 start .../backend/src/index.js --name tomodaki-api --watch)
```

Cek: `pm2 logs tomodaki-api` → muncul log `TOMODAKI Dashboard API berjalan`.

## Langkah 5 — Konfigurasi Nginx + HTTPS (aaPanel)

1. Buat site di aaPanel untuk domain (root = `/www/wwwroot/tomodaki/web/dist`).
2. Salin isi `deploy/nginx.conf.example` ke konfigurasi site (atau set Reverse Proxy
   manual untuk `/api` dan `/socket.io` ke `127.0.0.1:3001`).
3. **Sertakan `proxy_set_header` WebSocket** pada `/socket.io/` (sudah di contoh).
4. Aktifkan SSL via aaPanel (Let's Encrypt) → HTTP otomatis redirect ke HTTPS.

## Langkah 6 — VPS B: Behavior Pack + Companion

1. Install Behavior Pack `minecraft/behavior-pack/` ke BDS (lihat README-nya).
2. **Opsi A — HTTP langsung**: set `BACKEND_URL` di `transport.js` =
   `https://tomodaki.example.com/api/minecraft/events` dan `BACKEND_SECRET` sama.
   (Berfungsi hanya jika `@minecraft/server-net` aktif di BDS.)
3. **Opsi B — Companion (paling stabil)**:
   ```bash
   cd /path/to/minecraft/companion
   export BACKEND_URL="https://tomodaki.example.com/api/minecraft/events"
   export EVENT_SECRET="<sama-dengan-backend>"
   export LOG_FILE="/path/to/bds/logs/latest.log"   # untuk Pterodactyl
   pm2 start index.js --name tomodaki-companion
   pm2 save
   ```
   Detail: lihat `minecraft/companion/README.md`.

## Langkah 7 — Verifikasi

```bash
# Status API
curl https://tomodaki.example.com/api/health          # {"status":"ok"}
curl https://tomodaki.example.com/api/server/status   # online/offline + players

# Realtime (dari browser)
# Buka domain → Overview. Saat player join, LIVE activity muncul otomatis.

# Companion (VPS B)
pm2 logs tomodaki-companion   # harus ada "OK join <nama>"
```

## Troubleshooting

| Gejala | Penyebab / Solusi |
|---|---|
| `/api/server/status` offline terus | Firewall VPS B blokir UDP port; cek `MINECRAFT_HOST/PORT` |
| Event tidak masuk DB | Companion tidak jalan / `EVENT_SECRET` beda / `BACKEND_URL` salah |
| Socket tidak realtime | Nginx `/socket.io/` kurang header `Upgrade`/`Connection: upgrade` |
| 429 di backend | Polling Pterodactyl terlalu cepat → naikkan `SERVER_POLL_INTERVAL_MS` |
| XUID tampil di frontend | Gunakan build lama / cache → rebuild frontend |
