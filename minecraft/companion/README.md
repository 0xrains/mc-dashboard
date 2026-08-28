# TOMODAKI Companion — Log Bridge

Forward event collector dari **Bedrock Dedicated Server** (console JSON bridge) ke
backend dashboard.

**Kapan dipakai:** ketika `@minecraft/server-net` (HTTP dari Script API) tidak aktif
di BDS — ini **wajib** untuk arsitektur **split-VPS** (BDS di VPS terpisah dari
dashboard). Tanpa ini, event join/leave/death dll. tidak sampai ke database.

## Cara Kerja

```
BDS console: TOMODAKI_EVENT {"id":"...","type":"join",...}
        │
        v
  Companion (VPS Minecraft)
        │  (HTTP POST + retry)
        v
  Backend /api/minecraft/events  (VPS dashboard)
```

## Konfigurasi

Set env (lihat `.env.example`):

| Var | Keterangan |
|---|---|
| `BACKEND_URL` | URL backend, mis. `https://tomodaki.example.com/api/minecraft/events` |
| `EVENT_SECRET` | Sama dengan `MINECRAFT_EVENT_SECRET` di `.env` backend |
| `LOG_FILE` | Path ke `logs/latest.log` BDS (mode Pterodactyl). Kosong = mode stdin |
| `RETRY_DELAY_MS` / `MAX_RETRIES` | Retry & backoff pengiriman |

## Menjalankan

### Mode stdin (BDS langsung / wrapper)

Pipe stdout BDS ke companion:

```bash
node /path/to/minecraft/companion/index.js < <(tail -f /path/bds/logs/latest.log)
```

Atau jika BDS dijalankan manual:

```bash
./bedrock_server ... | node /path/to/minecraft/companion/index.js
```

### Mode file (BDS di bawah Pterodactyl)

BDS menulis console ke `logs/latest.log`. Jalankan companion sebagai proses terpisah
(mis. via PM2 di VPS Minecraft):

```bash
export BACKEND_URL="https://tomodaki.example.com/api/minecraft/events"
export EVENT_SECRET="<sama-dengan-backend>"
export LOG_FILE="/path/to/bds/logs/latest.log"
node index.js
```

Dengan PM2:

```bash
pm2 start index.js --name tomodaki-companion
pm2 save
```

## Verifikasi

- Log startup: `[TOMODAKI-COMPANION] Mode file — tail ...`
- Saat player join, muncul log `[TOMODAKI-COMPANION] OK join <nama>`
- Cek backend: player muncul di `/api/players/online`
