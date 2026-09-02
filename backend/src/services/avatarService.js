// ---------------------------------------------------------------------------
// Avatar Service — pool UUID avatar fixed untuk player (mc-heads.net)
// ---------------------------------------------------------------------------
// Setiap player mendapat SATU avatar unik yang dipersist di kolom Player.avatarUuid.
// Assignment dilakukan saat player dibuat (atau lazy backfill untuk player lama),
// sehingga konsisten di semua halaman (profil, online, activity, leaderboard).
// ---------------------------------------------------------------------------
const AVATAR_POOL = [
    "c5ef334745934f398bb12eaa40dd986e",
    "8881169e6eb74a328562f6a725fb2abb",
    "031bf74a8bc9477ab0ff05effb7cd67a",
    "c7d214c3cce64056b410a906b88ad67a",
    "8667ba71b85a4004af54457a9734eed7",
    "069a79f444e94726a5befca90e38aaf5",
    "c3057b8df69348ee9fb8beac4f361228",
    "e2a18e0a9cab4cf5a3436ac3b1f924ab",
    "4e136368064044278b3de2f0a41ce243",
    "cb52e7d6534e4f329bd0a1b51c83a5f1",
    "6ba249cc3b3c486cb33411d23cb8aaa9",
    "e412d9d153df47029731151744960c56",
    // index 12 = default saat pool habis:
    "c06f89064c8a49119c29ea1dbd1aab82",
];

/** UUID avatar eksklusif untuk pemilik server (role Owner). */
export const OWNER_AVATAR_UUID = "8d06ae5c2a1a4726aa9941baa913cb96";

/** Cari UUID pertama di pool yang belum dipakai player mana pun. */
export async function getNextAvatarUuid(client) {
    const used = await client.player.findMany({
        where: { avatarUuid: { not: null } },
        select: { avatarUuid: true },
    });
    const usedSet = new Set(used.map((p) => p.avatarUuid));
    for (const uuid of AVATAR_POOL) {
        if (!usedSet.has(uuid)) {
            return uuid;
        }
    }
    return AVATAR_POOL[AVATAR_POOL.length - 1]; // default
}
//# sourceMappingURL=avatarService.js.map
