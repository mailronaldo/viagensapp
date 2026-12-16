"use server";

import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { requireTripAccess } from "@/lib/access";
import { attachmentFromForm } from "@/lib/attachment";
import { fail, parseDecimal, str } from "@/lib/form";
import { isInTripGroup } from "@/services/trip-travelers";
import { listClientCurrencyCodes } from "@/services/currencies";
import { getPassCategoryId } from "@/services/catalogs";
import { deletePaymentsFor, recomputeStatus } from "@/services/payments";

function travelerHubPath(tripId: string, travelerId: string | null) {
  return travelerId === null ? `/trips/${tripId}/travelers/owner` : `/trips/${tripId}/travelers/${travelerId}`;
}

function itemEditPath(tripId: string, itemId: string) {
  return `/trips/${tripId}/itinerary/items/${itemId}`;
}

function bookingEditPath(tripId: string, bookingId: string) {
  return `/trips/${tripId}/transports/${bookingId}`;
}

/**
 * `passTypeId`/`usageMode` em comum entre adicionar e editar passe. O campo
 * que não é o modo ativo (`validityDays` em USAGE_LIMIT, `maxUses` em
 * VALIDITY_DAYS) é gravado como null, mesmo que o formulário tenha mandado
 * algo — mantém o dado sempre coerente com o modo escolhido.
 */
async function parsePassModeValues(formData: FormData, back: string) {
  const passTypeId = str(formData, "passTypeId");
  if (!passTypeId) fail(back, "Selecione o tipo do passe.");
  const [passType] = await db.select({ id: t.passTypes.id }).from(t.passTypes).where(eq(t.passTypes.id, passTypeId!)).limit(1);
  if (!passType) fail(back, "Tipo de passe inválido.");

  const usageMode = str(formData, "usageMode");
  if (usageMode !== "VALIDITY_DAYS" && usageMode !== "USAGE_LIMIT") fail(back, "Selecione a gestão do passe.");

  const validityRaw = str(formData, "validityDays");
  const validityDaysRaw = validityRaw ? Number(validityRaw) : null;
  if (validityRaw && (!Number.isInteger(validityDaysRaw) || (validityDaysRaw ?? 0) <= 0)) {
    fail(back, "Validade em dias inválida.");
  }
  const maxUsesRaw = str(formData, "maxUses");
  const maxUsesParsed = maxUsesRaw ? Number(maxUsesRaw) : null;
  if (maxUsesRaw && (!Number.isInteger(maxUsesParsed) || (maxUsesParsed ?? 0) <= 0)) {
    fail(back, "Limite de uso inválido.");
  }

  return {
    passTypeId: passTypeId!,
    usageMode: usageMode as "VALIDITY_DAYS" | "USAGE_LIMIT",
    validityDays: usageMode === "VALIDITY_DAYS" ? validityDaysRaw : null,
    maxUses: usageMode === "USAGE_LIMIT" ? maxUsesParsed : null,
  };
}

async function ownItem(tripId: string, itemId: string) {
  const [row] = await db
    .select({ id: t.itineraryItems.id, date: t.itineraryItems.date })
    .from(t.itineraryItems)
    .where(and(eq(t.itineraryItems.id, itemId), eq(t.itineraryItems.tripId, tripId)))
    .limit(1);
  return row ?? null;
}

export async function addPassAction(tripId: string, travelerId: string, formData: FormData) {
  const { trip } = await requireTripAccess(tripId, { write: true });
  const realTravelerId = travelerId === "owner" ? null : travelerId;
  const back = travelerHubPath(tripId, realTravelerId);
  if (!(await isInTripGroup(trip, realTravelerId))) fail(back, "Esse viajante não está no grupo desta viagem.");

  const name = str(formData, "name");
  if (!name) fail(back, "Informe o nome do passe.");

  const currency = str(formData, "currency");
  if (currency) {
    const validCurrencies = await listClientCurrencyCodes(trip.ownerId);
    if (!validCurrencies.includes(currency)) fail(back, "Moeda inválida.");
  }
  const priceRaw = str(formData, "price");
  const price = parseDecimal(priceRaw, { positive: true });
  if (priceRaw && price === null) fail(back, "Valor do passe inválido.");

  const mode = await parsePassModeValues(formData, back);

  const attachmentDocumentId = await attachmentFromForm({
    tripId,
    formData,
    fileField: "attachment",
    doc: { type: "TICKET", title: `Passe — ${name}` },
    back,
    current: null,
  });

  await db.insert(t.passes).values({
    tripId,
    travelerId: realTravelerId,
    name,
    provider: str(formData, "provider"),
    orderNumber: str(formData, "orderNumber"),
    reservationCode: str(formData, "reservationCode"),
    managementUrl: str(formData, "managementUrl"),
    attachmentDocumentId,
    ...mode,
    price,
    currency: price ? (currency ?? "BRL") : null,
    // Sem status manual — vira "Pago" sozinho quando a soma dos pagamentos bater com o total.
    status: "A_PAGAR",
    category: await getPassCategoryId(mode.passTypeId),
    passNumber: str(formData, "passNumber"),
    details: str(formData, "details"),
    activationDate: str(formData, "activationDate"),
  });
  redirect(back);
}

async function updatePass(tripId: string, ownerId: string, passId: string, formData: FormData, back: string) {
  const [pass] = await db.select().from(t.passes).where(and(eq(t.passes.id, passId), eq(t.passes.tripId, tripId))).limit(1);
  if (!pass) fail(back, "Passe não encontrado.");

  const name = str(formData, "name");
  if (!name) fail(back, "Informe o nome do passe.");

  const currency = str(formData, "currency");
  if (currency) {
    const validCurrencies = await listClientCurrencyCodes(ownerId);
    if (!validCurrencies.includes(currency)) fail(back, "Moeda inválida.");
  }
  const priceRaw = str(formData, "price");
  const price = parseDecimal(priceRaw, { positive: true });
  if (priceRaw && price === null) fail(back, "Valor do passe inválido.");

  const mode = await parsePassModeValues(formData, back);
  if (mode.maxUses !== null) {
    const [activityUsages, transportUsages] = await Promise.all([
      db.select({ id: t.activityPassUsages.id }).from(t.activityPassUsages).where(eq(t.activityPassUsages.passId, passId)),
      db.select({ id: t.transportPassUsages.id }).from(t.transportPassUsages).where(eq(t.transportPassUsages.passId, passId)),
    ]);
    if (activityUsages.length + transportUsages.length > mode.maxUses) {
      fail(back, "Esse passe já tem mais usos lançados do que o novo limite.");
    }
  }

  const attachmentDocumentId = await attachmentFromForm({
    tripId,
    formData,
    fileField: "attachment",
    removeField: "removeAttachment",
    doc: { type: "TICKET", title: `Passe — ${name}` },
    back,
    current: pass.attachmentDocumentId,
  });

  await db
    .update(t.passes)
    .set({
      name,
      provider: str(formData, "provider"),
      orderNumber: str(formData, "orderNumber"),
      reservationCode: str(formData, "reservationCode"),
      managementUrl: str(formData, "managementUrl"),
      attachmentDocumentId,
      ...mode,
      price,
      currency: price ? (currency ?? "BRL") : null,
      category: await getPassCategoryId(mode.passTypeId),
      passNumber: str(formData, "passNumber"),
      details: str(formData, "details"),
      activationDate: str(formData, "activationDate"),
    })
    .where(eq(t.passes.id, passId));
  // O valor pode ter mudado — recalcula se ainda bate com os pagamentos já lançados.
  await recomputeStatus("PASS", passId);
}

export async function updatePassAction(tripId: string, travelerId: string, passId: string, formData: FormData) {
  const { trip } = await requireTripAccess(tripId, { write: true });
  const realTravelerId = travelerId === "owner" ? null : travelerId;
  const back = travelerHubPath(tripId, realTravelerId);
  await updatePass(tripId, trip.ownerId, passId, formData, back);
  redirect(back);
}

/** Edita o passe a partir do painel "Passe" de uma atividade (onde ele está sendo usado). */
export async function updatePassFromItemAction(tripId: string, itemId: string, passId: string, formData: FormData) {
  const { trip } = await requireTripAccess(tripId, { write: true });
  const back = itemEditPath(tripId, itemId);
  await updatePass(tripId, trip.ownerId, passId, formData, back);
  redirect(back);
}

/** Total de usos do passe, somando atividades + transportes. */
async function countPassUsages(passId: string) {
  const [activityUsages, transportUsages] = await Promise.all([
    db.select({ id: t.activityPassUsages.id }).from(t.activityPassUsages).where(eq(t.activityPassUsages.passId, passId)),
    db.select({ id: t.transportPassUsages.id }).from(t.transportPassUsages).where(eq(t.transportPassUsages.passId, passId)),
  ]);
  return activityUsages.length + transportUsages.length;
}

export async function deletePassAction(tripId: string, travelerId: string, passId: string) {
  await requireTripAccess(tripId, { write: true });
  const realTravelerId = travelerId === "owner" ? null : travelerId;
  const back = travelerHubPath(tripId, realTravelerId);

  if ((await countPassUsages(passId)) > 0) {
    fail(back, "Esse passe já tem usos lançados em atividades ou transportes — remova os usos antes de excluir.");
  }

  await db.delete(t.passes).where(and(eq(t.passes.id, passId), eq(t.passes.tripId, tripId)));
  await deletePaymentsFor("PASS", passId);
  redirect(back);
}

export async function useItemPassAction(tripId: string, itemId: string, formData: FormData) {
  await requireTripAccess(tripId, { write: true });
  const back = itemEditPath(tripId, itemId);
  const item = await ownItem(tripId, itemId);
  if (!item) redirect(`/trips/${tripId}/itinerary`);

  const passId = str(formData, "passId");
  if (!passId) fail(back, "Selecione um passe.");

  const [pass] = await db
    .select()
    .from(t.passes)
    .where(and(eq(t.passes.id, passId), eq(t.passes.tripId, tripId)))
    .limit(1);
  if (!pass) fail(back, "Passe não encontrado nesta viagem.");

  if (pass.usageMode === "USAGE_LIMIT" && pass.maxUses !== null && (await countPassUsages(passId)) >= pass.maxUses) {
    fail(back, "Esse passe já atingiu o limite de usos.");
  }

  await db.insert(t.activityPassUsages).values({ itemId, passId }).onConflictDoNothing();
  if (!pass.activationDate && !pass.firstUsedAt) {
    await db.update(t.passes).set({ firstUsedAt: item.date }).where(eq(t.passes.id, passId));
  }
  redirect(back);
}

export async function removeItemPassUsageAction(tripId: string, itemId: string, usageId: string) {
  await requireTripAccess(tripId, { write: true });
  await db
    .delete(t.activityPassUsages)
    .where(and(eq(t.activityPassUsages.id, usageId), eq(t.activityPassUsages.itemId, itemId)));
  redirect(itemEditPath(tripId, itemId));
}

async function ownBooking(tripId: string, bookingId: string) {
  const [row] = await db
    .select({ id: t.bookings.id })
    .from(t.bookings)
    .where(and(eq(t.bookings.id, bookingId), eq(t.bookings.tripId, tripId)))
    .limit(1);
  return !!row;
}

/** Data do primeiro trecho (truncada), pra gravar `firstUsedAt` — cai pro dia de hoje se nenhum trecho tiver data. */
async function firstLegDate(bookingId: string) {
  const [leg] = await db
    .select({ originAt: t.bookingLegs.originAt })
    .from(t.bookingLegs)
    .where(eq(t.bookingLegs.bookingId, bookingId))
    .orderBy(asc(t.bookingLegs.legOrder))
    .limit(1);
  return leg?.originAt ? leg.originAt.slice(0, 10) : new Date().toISOString().slice(0, 10);
}

export async function updatePassFromBookingAction(tripId: string, bookingId: string, passId: string, formData: FormData) {
  const { trip } = await requireTripAccess(tripId, { write: true });
  const back = bookingEditPath(tripId, bookingId);
  await updatePass(tripId, trip.ownerId, passId, formData, back);
  redirect(back);
}

export async function useBookingPassAction(tripId: string, bookingId: string, formData: FormData) {
  await requireTripAccess(tripId, { write: true });
  const back = bookingEditPath(tripId, bookingId);
  if (!(await ownBooking(tripId, bookingId))) redirect(`/trips/${tripId}/transports`);

  const passId = str(formData, "passId");
  if (!passId) fail(back, "Selecione um passe.");

  const [pass] = await db
    .select()
    .from(t.passes)
    .where(and(eq(t.passes.id, passId), eq(t.passes.tripId, tripId)))
    .limit(1);
  if (!pass) fail(back, "Passe não encontrado nesta viagem.");

  if (pass.usageMode === "USAGE_LIMIT" && pass.maxUses !== null && (await countPassUsages(passId)) >= pass.maxUses) {
    fail(back, "Esse passe já atingiu o limite de usos.");
  }

  await db.insert(t.transportPassUsages).values({ bookingId, passId }).onConflictDoNothing();
  if (!pass.activationDate && !pass.firstUsedAt) {
    await db.update(t.passes).set({ firstUsedAt: await firstLegDate(bookingId) }).where(eq(t.passes.id, passId));
  }
  redirect(back);
}

export async function removeBookingPassUsageAction(tripId: string, bookingId: string, usageId: string) {
  await requireTripAccess(tripId, { write: true });
  await db
    .delete(t.transportPassUsages)
    .where(and(eq(t.transportPassUsages.id, usageId), eq(t.transportPassUsages.bookingId, bookingId)));
  redirect(bookingEditPath(tripId, bookingId));
}
