# Plan: Ubah Warna Role (Operator=red, Admin=amber), Hapus VIP, Owner untuk XUID 2535438742660719

## Temuan Analisis (konteks untuk implementer)

- **XUID SUDAH tertangani end-to-end.** Companion sudah meng-enrich `xuid: null` dari event behavior pack memakai regex baris `Player connected:` / `Player Spawned:` di LOG_FILE (`minecraft/companion/index.js:103-118`, injection di `index.js:222-236`). Sample log user cocok dengan `XUID_RE_SPAWNED`. **Tidak ada perubahan pipeline XUID** di companion/backend/behavior-pack.
- **Alur role:** `permissions.json` BDS → companion `readPermissions()` (capitalize, mis. `"operator"` → `"Operator"`) → dikirim di `event.player.role` → backend `findOrCreatePlayer` update role bila berubah (`backend/src/services/playerService.js:11`) → frontend render warna via `ROLE_META` (`frontend/src/lib/constants.ts:21`, dipakai hanya oleh `RoleBadge` di `frontend/src/components/ui/Badge.tsx:35`).
- `"Operator"` saat ini jatuh ke fallback Member (slate) karena `ROLE_META` tidak punya key `Operator`.
- Backend `minecraftEventController.js` menerima `role` sebagai string bebas (zod `z.string().optional()`) — tidak perlu perubahan backend.
- **Keputusan user:** (1) override "Owner" diterapkan di **companion** via env; (2) **tidak ada** player lama ber-role VIP di database → tidak perlu migrasi DB.

## Perubahan

### 1. Frontend — `frontend/src/lib/constants.ts`
Ganti `ROLE_META` (hapus VIP, tambah Operator, ubah Admin ke amber):
```ts
export const ROLE_META: Record<string, { label: string; color: string }> = {
  Member: { label: "Member", color: "bg-slate-600/40 text-slate-300" },
  Operator: { label: "Operator", color: "bg-red-500/20 text-red-300" },
  Mod: { label: "Mod", color: "bg-blue-500/20 text-blue-300" },
  Admin: { label: "Admin", color: "bg-amber-500/20 text-amber-300" },
  Owner: { label: "Owner", color: "bg-purple-500/20 text-purple-300" },
};
```
Update komentar doc di atasnya (hapus sebutan VIP, sebutkan Operator).

### 2. Frontend — `frontend/src/components/ui/Badge.tsx` (komentar saja)
Line 34: ubah `(Owner/Admin/Mod/VIP/Member)` → `(Owner/Admin/Operator/Mod/Member)`.

### 3. Frontend — `frontend/scripts/mock-api.mjs` (data mock dev)
Hapus role `"VIP"` pada p3 (DiamondHunter, line 15) dan p6 (EnderQueen, line 18) — ganti mis. `"Member"` / `"Operator"`.

### 4. Companion — `minecraft/companion/index.js`
Tambah config + override setelah blok enrichment role dari `permissionsByXuid` (sekitar line 228-233):
```js
// Config (dekat konstanta env lain, ~line 56-61):
const OWNER_XUIDS = new Set(
  (process.env.OWNER_XUIDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

// Di handleLine, setelah blok role permissions.json:
if (event.player && event.player.xuid && OWNER_XUIDS.has(String(event.player.xuid))) {
  event.player.role = "Owner";
}
```
Override diletakkan SETELAH enrichment permissions agar selalu menang. Opsional: log jumlah owner xuid saat startup.

### 5. Companion — file konfigurasi
- `minecraft/companion/.env.example`: tambah `OWNER_XUIDS=` + komentar (comma-separated xuid yang dipaksa role "Owner").
- `minecraft/companion/ecosystem.config.js`: tambah `OWNER_XUIDS: "2535438742660719"` di blok `env`.
- Opsional: `minecraft/companion/.env` (lokal) — nilai sama, bila dijalankan tanpa PM2.

### 6. Dokumentasi/komentar (tanpa perubahan perilaku)
- `backend/prisma/schema.prisma:30`: komentar `// Member | VIP | Mod | Admin | Owner` → `// Member | Operator | Mod | Admin | Owner` (komentar saja, TIDAK ada migrasi).
- `minecraft/behavior-pack/README.md:64`: update daftar role (hapus VIP, tambah Operator).

## Out of Scope
- Tidak ada perubahan backend (schema valid, role string bebas).
- Tidak ada perubahan behavior pack (`events.js` tetap kirim `xuid: null` — companion yang mengisi).
- Tidak ada migrasi/seed DB (user konfirmasi tak ada row VIP).

## Validasi
1. Frontend: `npm run build` (tsc + vite) dan lint di `frontend/`.
2. Companion: `node --check index.js`.
3. Uji enrichment manual: buat file log uji berisi baris `Player Spawned: Oxrains xuid: 2535438742660719, pfid: X` + baris `TOMODAKI_EVENT {...,"player":{"name":"Oxrains","xuid":null},...}`, jalankan companion dengan `LOG_FILE` menunjuk file itu → verifikasi event terkirim membawa `xuid: "2535438742660719"` dan `role: "Owner"`.
4. Visual: badge Operator merah, Admin amber, VIP tidak ada lagi.

## Risiko / Catatan Deploy
- Player "Oxrains" yang sudah ada di DB dengan role lain akan otomatis ter-update ke "Owner" pada event berikutnya (logika `findOrCreatePlayer`).
- Setelah deploy, restart PM2 (`pm2 restart tomodaki-companion`) agar env `OWNER_XUIDS` terbaca.
