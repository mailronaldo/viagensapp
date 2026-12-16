"use server";

import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { requireTripAccess } from "@/lib/access";
import { fail, str } from "@/lib/form";
import { isInTripGroup } from "@/services/trip-travelers";

function bookingEditPath(tripId: string, bookingId: string) {
  return `/trips/${tripId}/transports/${bookingId}`;
}

async function ownLeg(tripId: string, bookingId: string, legId: string) {
  const [row] = await db
    .select({ id: t.bookingLegs.id })
    .from(t.bookingLegs)
    .innerJoin(t.bookings, eq(t.bookings.id, t.bookingLegs.bookingId))
    .where(and(eq(t.bookingLegs.id, legId), eq(t.bookingLegs.bookingId, bookingId), eq(t.bookings.tripId, tripId)))
    .limit(1);
  return !!row;
}

function parseSuitcaseCount(formData: FormData, name: string, back: string, label: string) {
  const raw = str(formData, name);
  const n = raw ? Number(raw) : 0;
  if (!Number.isInteger(n) || n < 0 || n > 3) fail(back, `Quantidade de ${label} inválida.`);
  return n;
}

function parseBaggageValues(formData: FormData, back: string) {
  const bagIncluded = str(formData, "bagIncluded") === "true";
  const smallSuitcaseIncluded = str(formData, "smallSuitcaseIncluded") === "true";
  const checkedSuitcaseCount = parseSuitcaseCount(formData, "checkedSuitcaseCount", back, "mala despachada (23kg)");
  const checkedSuitcase32Count = parseSuitcaseCount(formData, "checkedSuitcase32Count", back, "mala despachada (32kg)");
  const requiresLuggageTag = formData.get("requiresLuggageTag") === "on";
  const details = str(formData, "details");
  return { bagIncluded, smallSuitcaseIncluded, checkedSuitcaseCount, checkedSuitcase32Count, requiresLuggageTag, details };
}

/**
 * Permite marcar mais de um trecho (ida + volta, tipicamente) num só
 * lançamento, já que a bagagem contratada costuma ser igual nos dois
 * sentidos: insere uma linha por trecho, pulando em silêncio o(s) trecho(s)
 * em que esse viajante já tem bagagem cadastrada (mesmo padrão de
 * try/catch já usado pro caso de 1 trecho só).
 */
export async function addBaggageAction(tripId: string, bookingId: string, formData: FormData) {
  const { trip } = await requireTripAccess(tripId, { write: true });
  const back = bookingEditPath(tripId, bookingId);

  const legIds = formData.getAll("legIds").map(String).filter(Boolean);
  if (legIds.length === 0) fail(back, "Selecione ao menos um trecho.");
  for (const legId of legIds) {
    if (!(await ownLeg(tripId, bookingId, legId))) fail(back, "Trecho inválido.");
  }

  const travelerRaw = str(formData, "travelerId");
  const travelerId = travelerRaw === "owner" ? null : travelerRaw;
  if (!(await isInTripGroup(trip, travelerId))) fail(back, "Esse viajante não está nesta viagem.");

  const v = parseBaggageValues(formData, back);

  let inserted = 0;
  for (const legId of legIds) {
    try {
      await db.insert(t.bookingBaggages).values({ bookingLegId: legId, travelerId, ...v });
      inserted++;
    } catch {
      // Esse viajante já tem bagagem cadastrada nesse trecho — ignora e segue pros outros.
    }
  }
  if (inserted === 0) fail(back, "Esse viajante já tem bagagem cadastrada em todos os trechos selecionados.");
  redirect(back);
}

export async function updateBaggageAction(tripId: string, bookingId: string, baggageId: string, formData: FormData) {
  await requireTripAccess(tripId, { write: true });
  const back = bookingEditPath(tripId, bookingId);

  const [current] = await db
    .select({ id: t.bookingBaggages.id })
    .from(t.bookingBaggages)
    .innerJoin(t.bookingLegs, eq(t.bookingLegs.id, t.bookingBaggages.bookingLegId))
    .where(and(eq(t.bookingBaggages.id, baggageId), eq(t.bookingLegs.bookingId, bookingId)))
    .limit(1);
  if (!current) fail(back, "Bagagem não encontrada.");

  const v = parseBaggageValues(formData, back);
  await db.update(t.bookingBaggages).set(v).where(eq(t.bookingBaggages.id, baggageId));
  redirect(back);
}

export async function deleteBaggageAction(tripId: string, bookingId: string, baggageId: string) {
  await requireTripAccess(tripId, { write: true });
  const [current] = await db
    .select({ id: t.bookingBaggages.id })
    .from(t.bookingBaggages)
    .innerJoin(t.bookingLegs, eq(t.bookingLegs.id, t.bookingBaggages.bookingLegId))
    .where(and(eq(t.bookingBaggages.id, baggageId), eq(t.bookingLegs.bookingId, bookingId)))
    .limit(1);
  if (current) await db.delete(t.bookingBaggages).where(eq(t.bookingBaggages.id, baggageId));
  redirect(bookingEditPath(tripId, bookingId));
}
