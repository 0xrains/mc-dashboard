import { PrismaClient } from "@prisma/client";

// Singleton PrismaClient — mencegah koneksi database yang bocor
// saat hot-reload (tsx watch) maupun multi-import.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}