import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db, t } from "@/db";

/** Vistos de um viajante (ou do dono, quando `travelerId` nulo) na viagem. */
export async function listTravelerVisas(tripId: string, travelerId: string | null) {
  return db
    .select()
    .from(t.travelVisas)
    .where(and(eq(t.travelVisas.tripId, tripId), travelerId === null ? isNull(t.travelVisas.travelerId) : eq(t.travelVisas.travelerId, travelerId)))
    .orderBy(asc(t.travelVisas.name));
}
