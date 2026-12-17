"use server";

import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { requireTripAccess } from "@/lib/access";
import { attachmentFromForm } from "@/lib/attachment";
import { fail, parseDecimal, str } from "@/lib/form";
import { isInTripGroup } from "@/services/trip-travelers";
import { listClientCurrencyCodes } from "@/services/currencies";
import { getTransportCategoryId } from "@/services/catalogs";
import { deletePaymentsFor, recomputeStatus } from "@/services/payments";

function bookingEditPath(tripId: string, bookingId: string) {
  return `/trips/${tripId}/transports/${bookingId}`;
}

async function parseSeatCost(ownerId: string, formData: FormData, back: string) {
  const currency = str(formData, "currency");
  if (currency) {
    const validCurrencies = await listClientCurrencyCodes(ownerId);
    if (!validCurrencies.includes(currency)) fail(back, "Moeda inválida.");
  }
  const priceRaw = str(formData, "price");
  const price = parseDecimal(priceRaw, { positive: true });
  if (priceRaw && price === null) fail(back, "Valor do assento inválido.");

  return {
    price,
    currency: price ? (currency ?? "BRL") : null,
    category: await getTransportCategoryId(),
    details: str(formData, "details"),
  };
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

export async function addSeatAction(tripId: string, bookingId: string, formData: FormData) {
  const { trip } = await requireTripAccess(tripId, { write: true });
  const back = bookingEditPath(tripId, bookingId);

  const legId = str(formData, "legId");
  if (!legId || !(await ownLeg(tripId, bookingId, legId))) fail(back, "Trecho inválido.");

  const travelerRaw = str(formData, "travelerId");
  const travelerId = travelerRaw === "owner" ? null : travelerRaw;
  if (!(await isInTripGroup(trip, travelerId))) fail(back, "Esse viajante não está nesta viagem.");

  const seat = str(formData, "seat");
  if (!seat) fail(back, "Informe o assento.");

  const cost = await parseSeatCost(trip.ownerId, formData, back);

  const attachmentDocumentId = await attachmentFromForm({
    tripId,
    formData,
    fileField: "attachment",
    doc: { type: "RECEIPT", title: `Comprovante — assento ${seat}` },
    back,
    current: null,
  });

  try {
    await db.insert(t.bookingSeats).values({ bookingLegId: legId, travelerId, seat, ...cost, attachmentDocumentId, status: "A_PAGAR" });
  } catch {
    fail(back, "Esse viajante já tem assento cadastrado neste trecho.");
  }
  redirect(back);
}

export async function updateSeatAction(tripId: string, bookingId: string, seatId: string, formData: FormData) {
  const { trip } = await requireTripAccess(tripId, { write: true });
  const back = bookingEditPath(tripId, bookingId);

  const [current] = await db
    .select({ id: t.bookingSeats.id, attachmentDocumentId: t.bookingSeats.attachmentDocumentId })
    .from(t.bookingSeats)
    .innerJoin(t.bookingLegs, eq(t.bookingLegs.id, t.bookingSeats.bookingLegId))
    .where(and(eq(t.bookingSeats.id, seatId), eq(t.bookingLegs.bookingId, bookingId)))
    .limit(1);
  if (!current) fail(back, "Assento não encontrado.");

  const seat = str(formData, "seat");
  if (!seat) fail(back, "Informe o assento.");

  const cost = await parseSeatCost(trip.ownerId, formData, back);

  const attachmentDocumentId = await attachmentFromForm({
    tripId,
    formData,
    fileField: "attachment",
    removeField: "removeAttachment",
    doc: { type: "RECEIPT", title: `Comprovante — assento ${seat}` },
    back,
    current: current.attachmentDocumentId,
  });

  await db.update(t.bookingSeats).set({ seat, ...cost, attachmentDocumentId }).where(eq(t.bookingSeats.id, seatId));
  // O valor pode ter mudado — recalcula se ainda bate com os pagamentos já lançados.
  await recomputeStatus("BOOKING_SEAT", seatId);
  redirect(back);
}

export async function deleteSeatAction(tripId: string, bookingId: string, seatId: string) {
  await requireTripAccess(tripId, { write: true });
  const [current] = await db
    .select({ id: t.bookingSeats.id })
    .from(t.bookingSeats)
    .innerJoin(t.bookingLegs, eq(t.bookingLegs.id, t.bookingSeats.bookingLegId))
    .where(and(eq(t.bookingSeats.id, seatId), eq(t.bookingLegs.bookingId, bookingId)))
    .limit(1);
  if (current) {
    await db.delete(t.bookingSeats).where(eq(t.bookingSeats.id, seatId));
    await deletePaymentsFor("BOOKING_SEAT", seatId);
  }
  redirect(bookingEditPath(tripId, bookingId));
}
