/*
  Warnings:

  - You are about to drop the column `rawGold` on the `PlayerStats` table. All the data in the column will be lost.
  - You are about to drop the column `rawIron` on the `PlayerStats` table. All the data in the column will be lost.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PlayerStats" (
    "playerId" TEXT NOT NULL PRIMARY KEY,
    "playtimeSeconds" INTEGER NOT NULL DEFAULT 0,
    "deaths" INTEGER NOT NULL DEFAULT 0,
    "playerKills" INTEGER NOT NULL DEFAULT 0,
    "mobKills" INTEGER NOT NULL DEFAULT 0,
    "joins" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 0,
    "xpProgress" INTEGER NOT NULL DEFAULT 0,
    "ironIngot" INTEGER NOT NULL DEFAULT 0,
    "goldIngot" INTEGER NOT NULL DEFAULT 0,
    "diamond" INTEGER NOT NULL DEFAULT 0,
    "emerald" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "PlayerStats_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_PlayerStats" ("deaths", "diamond", "emerald", "joins", "level", "mobKills", "playerId", "playerKills", "playtimeSeconds", "xpProgress") SELECT "deaths", "diamond", "emerald", "joins", "level", "mobKills", "playerId", "playerKills", "playtimeSeconds", "xpProgress" FROM "PlayerStats";
DROP TABLE "PlayerStats";
ALTER TABLE "new_PlayerStats" RENAME TO "PlayerStats";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
