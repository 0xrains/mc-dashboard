import { PrismaClient } from "@prisma/client";
// Singleton PrismaClient — mencegah koneksi database yang bocor
// saat hot-reload (tsx watch) maupun multi-import.
const globalForPrisma = globalThis;
export const prisma = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = prisma;
}
//# sourceMappingURL=prisma.js.map