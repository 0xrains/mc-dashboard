import { prisma } from "../lib/prisma.js";

// ---------------------------------------------------------------------------
// ProcessedEvent — idempotensi event collector.
// Menyimpan event ID yang sudah diproses agar retry/duplicate tidak
// menyebabkan double counting (TASK 17).
// ---------------------------------------------------------------------------

export async function isProcessed(eventId: string): Promise<boolean> {
  const found = await prisma.processedEvent.findUnique({
    where: { id: eventId },
  });
  return found !== null;
}

export async function markProcessed(eventId: string): Promise<void> {
  await prisma.processedEvent.upsert({
    where: { id: eventId },
    update: {},
    create: { id: eventId },
  });
}