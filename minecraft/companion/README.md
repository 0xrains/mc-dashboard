# TOMODAKI Companion â€” Log Bridge

Forward event collector dari **Bedrock Dedicated Server** (console JSON bridge) ke
backend dashboard. Dipakai ketika `@minecraft/server-net` tidak diaktifkan (masih
beta) â€” **wajib** untuk arsitektur **split-VPS** (BDS di VPS terpisah dari dashboard).

Behavior pack meng-output event sebagai satu baris `TOMODAKI_EVENT {...}` ke console
BDS. Companion membaca baris tersebut (dari file log atau stdin) lalu meneruskannya
ke backend `/api/minecraft/events`.

## Cara Kerja

```
BDS console: TOMODAKI_EVENT {"id":"...","type":"join",...}
        â”‚
        v
  Companion (VPS Minecraft / host)
        â”‚  (HTTP POST X-Event-Secret + retry)
        v
  Backend /api/minecraft/events  (VPS dashboard)
```

## Persyaratan

- Node.js >= 18 (disarankan 20+)
- **Tanpa dependensi eksternal** â€” companion hanya memakai `node:` modules bawaan.
- Koneksi VPS B â†’ VPS A : **HTTPS 443** terbuka.

## Konfigurasi

Ada dua cara (env PM2 lebih diutamakan daripada `.env`):

### A. File `.env` (untuk `node index.js` langsung)

Salin `.env.example` â†’ `.env` di folder ini, lalu isi. Companion membacanya otomatis.

| Var | Keterangan |
|---|---|
| `BACKEND_URL` | URL backend, mis. `https://dashapi.rains.my.id/api/minecraft/events` |
| `EVENT_SECRET` | WAJIB sama dengan `MINECRAFT_EVENT_SECRET` di `.env` backend (VPS A). Kosong â†’ event ditolak (503/401) |
| `LOG_FILE` | **Path host** volume Pterodactyl ke file console BDS. Kosong = mode stdin |
| `RETRY_DELAY_MS` / `MAX_RETRIES` | Retry & backoff pengiriman |
| `POLL_INTERVAL_MS` | Interval polling file log (ms) |
| `MAX_QUEUE` | Batas antrian event di-memory (buang tertua saat penuh) |
| `SERVER_PROPERTIES_PATH` | Path host ke `server.properties` Pterodactyl. Kosongkan â†’ diturunkan otomatis dari folder `LOG_FILE` (`â€¦/volumes/<UUID>/server.properties`) |
| `PERMISSIONS_PATH` | Path host ke `permissions.json` (role player). Kosongkan → diturunkan otomatis dari folder `LOG_FILE` (`…/volumes/<UUID>/permissions.json`). Role = nilai `permission` (huruf pertama kapital); player yang tidak terdaftar → `Member` |
| `SERVER_INFO_POLL_INTERVAL_MS` | Interval kirim konfigurasi server ke backend (ms) |

### B. PM2 `ecosystem.config.js` (direkomendasikan)

Salin/sesuaikan `ecosystem.config.js`, set `env` di dalamnya, lalu jalankan.

> **Penting â€” path file log Pterodactyl:** perbedaan container vs host.
> - Di container: `/home/container/logs/tomodaki-console.log`
> - Di host (VPS B): `/var/lib/pterodactyl/volumes/<UUID>/logs/tomodaki-console.log`
>
> Companion berjalan di **host**, jadi `LOG_FILE` harus pakai **path host**.

### Mempersiapkan file log di Pterodactyl

BDS tidak selalu menulis `latest.log` di bawah Pterodactyl. Solusinya: alirkan stdout
server ke sebuah file dengan `tee` pada **Startup Command** panel:

```bash
mkdir -p /home/container/logs && ./bedrock_server 2>&1 | tee -a /home/container/logs/tomodaki-console.log
```

`tee -a` tetap meneruskan output ke console panel (kamu tetap bisa cek & mengirim
perintah) sekaligus menulis ke file yang di-tail companion.

## Konfigurasi Server (gamemode / difficulty / allow-cheats)

Ping RakNet Bedrock **tidak menyertakan `difficulty`**, sehingga dashboard tidak
bisa menampilkannya dari ping saja. Solusinya: Companion membaca `server.properties`
(langsung dari host VPS B) dan mengirimkan **hanya 3 key** â€” `gamemode`,
`difficulty`, `allow-cheats` â€” ke backend:

```text
server.properties  â†’  POST /api/minecraft/server-info  (X-Event-Secret)
```

- Backend menyimpan nilai ini di memori, lalu menggabungkannya ke `GET /api/server/status`.
- `BACKEND_URL` diubah otomatis (â€¦/events â†’ â€¦/server-info) â€” tidak perlu konfigurasi tambahan.
- Path `server.properties` diturunkan otomatis dari `LOG_FILE`; bisa di-override lewat `SERVER_PROPERTIES_PATH`.

Log saat berhasil:
```
[TOMODAKI-COMPANION] Server info terkirim: {"gamemode":"survival","difficulty":"easy","allowCheats":false}
```

## Menjalankan

### Mode file (BDS di bawah Pterodactyl) â€” direkomendasikan

```bash
export BACKEND_URL="https://dashapi.rains.my.id/api/minecraft/events"
export EVENT_SECRET="<sama-dengan-backend>"
export LOG_FILE="/var/lib/pterodactyl/volumes/<UUID>/logs/tomodaki-console.log"
node index.js
```

Dengan PM2 (pakai `ecosystem.config.js`):

```bash
pm2 start ecosystem.config.js
pm2 save
pm2 logs tomodaki-companion
```

### Mode stdin (BDS langsung / wrapper)

Pipe stdout BDS ke companion:

```bash
./bedrock_server ... | node /path/to/minecraft/companion/index.js
```

## Verifikasi

- Log startup menunjukkan mode & backend:
  ```
  [TOMODAKI-COMPANION] Backend: https://dashapi.rains.my.id/api/minecraft/events
  [TOMODAKI-COMPANION] Mode: file
  ```
  dan `Mode file - tail /var/lib/pterodactyl/volumes/<UUID>/logs/tomodaki-console.log`.
- Saat player join, muncul log `[TOMODAKI-COMPANION] OK join <nama> (attempt 1)`.
- Cek backend: player muncul di `/api/players/online`.

## Enrichment XUID (penting untuk identitas player)

`@minecraft/server` (versi 1.8.x) tidak mengekspos `player.xuid`, sehingga event dari
behavior pack berisi `xuid: null`. Tanpa XUID, backend (`findOrCreatePlayer`) akan
membuat **player baru untuk setiap event** â†’ pemain sama tampil beberapa kali.

Companion mengatasinya otomatis:

1. Membaca baris XUID yang ditulis BDS sendiri:
   - `Player connected: <nama>, xuid: <xuid>`
   - `Player Spawned: <nama> xuid: <xuid>, pfid: ...`
2. Menyimpan peta `nama â†’ xuid` (log: `XUID terdaftar (connected): <nama> = <xuid>`).
3. Saat mengirim event dengan `xuid: null`, mengisinya dari peta tersebut.

Dengan ini backend menemukan player yang sama via XUID â†’ tidak ada duplikasi.
> Catatan: pastikan companion sudah hidup sebelum player join (agar baris `Player
> connected` terbaca). Baris XUID yang sudah lewat sebelum companion start tidak
> diproses ulang karena companion mulai membaca dari akhir file.

## Troubleshooting

| Gejala | Penyebab / Solusi |
|---|---|
| Log `EVENT_SECRET kosong - event akan ditolak backend` | Isi `EVENT_SECRET` (sama dengan `MINECRAFT_EVENT_SECRET` di VPS A) |
| `Ditolak backend (HTTP 401)` | Secret tidak cocok dengan `MINECRAFT_EVENT_SECRET` |
| `Gagal setelah ... percobaan` | HTTPS 443 dari VPS B â†’ VPS A diblokir, atau `BACKEND_URL` salah |
| `Mode file` tapi tidak ada `OK` | `LOG_FILE` bukan path host yang benar, atau file belum menghasilkan baris `TOMODAKI_EVENT` |
| Event hilang saat server restart | Companion mulai membaca dari akhir file; event lama tidak diulang (normal) |
