import "server-only";
import { and, asc, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { listPassTypes } from "@/services/catalogs";

/** Soma de usos (atividade + transporte) por passe, pros ids informados — 2 subconsultas pra não duplicar linha por fan-out de join duplo. */
async function usageCountsByPassId(passIds?: string[]) {
  const [activityRows, transportRows] = await Promise.all([
    db
      .select({ passId: t.activityPassUsages.passId, count: sql<number>`count(*)`.mapWith(Number) })
      .from(t.activityPassUsages)
      .where(passIds ? inArray(t.activityPassUsages.passId, passIds) : undefined)
      .groupBy(t.activityPassUsages.passId),
    db
      .select({ passId: t.transportPassUsages.passId, count: sql<number>`count(*)`.mapWith(Number) })
      .from(t.transportPassUsages)
      .where(passIds ? inArray(t.transportPassUsages.passId, passIds) : undefined)
      .groupBy(t.transportPassUsages.passId),
  ]);
  const map = new Map<string, number>();
  for (const r of activityRows) map.set(r.passId, (map.get(r.passId) ?? 0) + r.count);
  for (const r of transportRows) map.set(r.passId, (map.get(r.passId) ?? 0) + r.count);
  return map;
}

async function passTypeIdByName(name: string) {
  const types = await listPassTypes();
  return types.find((pt) => pt.name.trim().toLowerCase() === name.trim().toLowerCase())?.id ?? null;
}

/** Todos os passes da viagem toda (todos os viajantes + dono), com o nome de quem é cada um e a contagem de usos. */
export async function listTripPasses(tripId: string, ownerName: string) {
  const rows = await db
    .select({ pass: t.passes, travelerName: t.travelers.name })
    .from(t.passes)
    .leftJoin(t.travelers, eq(t.travelers.id, t.passes.travelerId))
    .where(eq(t.passes.tripId, tripId))
    .orderBy(asc(t.passes.name));
  const usedCounts = await usageCountsByPassId(rows.map((r) => r.pass.id));
  return rows.map((r) => ({
    ...r.pass,
    travelerName: r.travelerName ?? `${ownerName} (dono da viagem)`,
    usedCount: usedCounts.get(r.pass.id) ?? 0,
  }));
}

/** Passes de um viajante (ou do dono, quando `travelerId` nulo) na viagem, com a contagem de usos. */
export async function listTravelerPasses(tripId: string, travelerId: string | null) {
  const rows = await db
    .select()
    .from(t.passes)
    .where(
      and(
        eq(t.passes.tripId, tripId),
        travelerId === null ? isNull(t.passes.travelerId) : eq(t.passes.travelerId, travelerId),
      ),
    )
    .orderBy(asc(t.passes.name));
  const usedCounts = await usageCountsByPassId(rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, usedCount: usedCounts.get(r.id) ?? 0 }));
}

/** Passes do grupo da viagem, do tipo "Atração", com vaga (uso < limite) e ainda não usados nesta atividade. */
export async function listAvailablePassesForItem(tripId: string, itemId: string) {
  const passTypeId = await passTypeIdByName("Atração");
  const alreadyUsed = await db
    .select({ passId: t.activityPassUsages.passId })
    .from(t.activityPassUsages)
    .where(eq(t.activityPassUsages.itemId, itemId));
  const usedIds = alreadyUsed.map((r) => r.passId);

  const conditions = [eq(t.passes.tripId, tripId)];
  if (passTypeId) conditions.push(eq(t.passes.passTypeId, passTypeId));
  if (usedIds.length > 0) conditions.push(notInArray(t.passes.id, usedIds));

  const rows = await db
    .select({ pass: t.passes, travelerName: t.travelers.name })
    .from(t.passes)
    .leftJoin(t.travelers, eq(t.travelers.id, t.passes.travelerId))
    .where(and(...conditions))
    .orderBy(asc(t.passes.name));

  const usedCounts = await usageCountsByPassId(rows.map((r) => r.pass.id));
  return rows
    .map((r) => ({ ...r.pass, travelerName: r.travelerName, usedCount: usedCounts.get(r.pass.id) ?? 0 }))
    .filter((p) => p.usageMode !== "USAGE_LIMIT" || p.maxUses === null || p.usedCount < p.maxUses);
}

/** Passes do grupo da viagem, do tipo "Transporte", com vaga (uso < limite) e ainda não usados neste transporte. */
export async function listAvailablePassesForBooking(tripId: string, bookingId: string) {
  const passTypeId = await passTypeIdByName("Transporte");
  const alreadyUsed = await db
    .select({ passId: t.transportPassUsages.passId })
    .from(t.transportPassUsages)
    .where(eq(t.transportPassUsages.bookingId, bookingId));
  const usedIds = alreadyUsed.map((r) => r.passId);

  const conditions = [eq(t.passes.tripId, tripId)];
  if (passTypeId) conditions.push(eq(t.passes.passTypeId, passTypeId));
  if (usedIds.length > 0) conditions.push(notInArray(t.passes.id, usedIds));

  const rows = await db
    .select({ pass: t.passes, travelerName: t.travelers.name })
    .from(t.passes)
    .leftJoin(t.travelers, eq(t.travelers.id, t.passes.travelerId))
    .where(and(...conditions))
    .orderBy(asc(t.passes.name));

  const usedCounts = await usageCountsByPassId(rows.map((r) => r.pass.id));
  return rows
    .map((r) => ({ ...r.pass, travelerName: r.travelerName, usedCount: usedCounts.get(r.pass.id) ?? 0 }))
    .filter((p) => p.usageMode !== "USAGE_LIMIT" || p.maxUses === null || p.usedCount < p.maxUses);
}

/** Passes já usados (e o total de usos de cada um) numa atividade específica. */
export async function getItemPassUsages(itemId: string) {
  const rows = await db
    .select({
      usage: t.activityPassUsages,
      pass: t.passes,
      travelerName: t.travelers.name,
    })
    .from(t.activityPassUsages)
    .innerJoin(t.passes, eq(t.passes.id, t.activityPassUsages.passId))
    .leftJoin(t.travelers, eq(t.travelers.id, t.passes.travelerId))
    .where(eq(t.activityPassUsages.itemId, itemId));
  if (rows.length === 0) return [];

  const usedCounts = await usageCountsByPassId([...new Set(rows.map((r) => r.pass.id))]);
  return rows.map((r) => ({ ...r, usedCount: usedCounts.get(r.pass.id) ?? 0 }));
}

/** Passes já usados (e o total de usos de cada um) num transporte específico. */
export async function getBookingPassUsages(bookingId: string) {
  const rows = await db
    .select({
      usage: t.transportPassUsages,
      pass: t.passes,
      travelerName: t.travelers.name,
    })
    .from(t.transportPassUsages)
    .innerJoin(t.passes, eq(t.passes.id, t.transportPassUsages.passId))
    .leftJoin(t.travelers, eq(t.travelers.id, t.passes.travelerId))
    .where(eq(t.transportPassUsages.bookingId, bookingId));
  if (rows.length === 0) return [];

  const usedCounts = await usageCountsByPassId([...new Set(rows.map((r) => r.pass.id))]);
  return rows.map((r) => ({ ...r, usedCount: usedCounts.get(r.pass.id) ?? 0 }));
}

/** Pra cada passe informado, as atividades (título + data) onde ele foi usado. */
export async function listUsagesForPasses(passIds: string[]) {
  const map = new Map<string, { itemTitle: string; itemDate: string }[]>();
  if (passIds.length === 0) return map;
  const rows = await db
    .select({ passId: t.activityPassUsages.passId, itemTitle: t.itineraryItems.title, itemDate: t.itineraryItems.date })
    .from(t.activityPassUsages)
    .innerJoin(t.itineraryItems, eq(t.itineraryItems.id, t.activityPassUsages.itemId))
    .where(inArray(t.activityPassUsages.passId, passIds))
    .orderBy(asc(t.itineraryItems.date));
  for (const r of rows) {
    const list = map.get(r.passId) ?? [];
    list.push({ itemTitle: r.itemTitle, itemDate: r.itemDate });
    map.set(r.passId, list);
  }
  return map;
}
