"use server";

import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { requireTripAccess } from "@/lib/access";
import { attachmentFromForm } from "@/lib/attachment";
import { ISO_DATE, fail, parseDecimal, str } from "@/lib/form";
import { isInTripGroup } from "@/services/trip-travelers";
import { listClientCurrencyCodes } from "@/services/currencies";
import { getVisaCategoryId } from "@/services/catalogs";
import { deletePaymentsFor, recomputeStatus } from "@/services/payments";

function travelerHubPath(tripId: string, travelerId: string | null) {
  return travelerId === null ? `/trips/${tripId}/travelers/owner` : `/trips/${tripId}/travelers/${travelerId}`;
}

async function parseVisaValues(ownerId: string, formData: FormData, back: string) {
  const name = str(formData, "name");
  if (!name) fail(back, "Informe o nome do visto.");

  const startDate = str(formData, "startDate");
  const endDate = str(formData, "endDate");
  if (startDate && !ISO_DATE.test(startDate)) fail(back, "Data de início inválida.");
  if (endDate && !ISO_DATE.test(endDate)) fail(back, "Data de vencimento inválida.");
  if (startDate && endDate && endDate < startDate) fail(back, "O vencimento não pode ser antes do início da validade.");

  const currency = str(formData, "currency");
  if (currency) {
    const validCurrencies = await listClientCurrencyCodes(ownerId);
    if (!validCurrencies.includes(currency)) fail(back, "Moeda inválida.");
  }
  const priceRaw = str(formData, "price");
  const price = parseDecimal(priceRaw, { positive: true });
  if (priceRaw && price === null) fail(back, "Valor inválido.");

  return {
    name: name!,
    issuer: str(formData, "issuer"),
    issuerUrl: str(formData, "issuerUrl"),
    visaNumber: str(formData, "visaNumber"),
    startDate,
    endDate,
    price,
    currency: price ? (currency ?? "BRL") : null,
    category: await getVisaCategoryId(),
    details: str(formData, "details"),
  };
}

export async function addVisaAction(tripId: string, travelerId: string, formData: FormData) {
  const { trip } = await requireTripAccess(tripId, { write: true });
  const realTravelerId = travelerId === "owner" ? null : travelerId;
  const back = travelerHubPath(tripId, realTravelerId);
  if (!(await isInTripGroup(trip, realTravelerId))) fail(back, "Esse viajante não está no grupo desta viagem.");

  const v = await parseVisaValues(trip.ownerId, formData, back);
  const attachmentDocumentId = await attachmentFromForm({
    tripId,
    formData,
    fileField: "attachment",
    doc: { type: "VISA", title: `Visto — ${v.name}` },
    back,
    current: null,
  });

  await db.insert(t.travelVisas).values({
    tripId,
    travelerId: realTravelerId,
    ...v,
    attachmentDocumentId,
    // Sem status manual — vira "Pago" sozinho quando a soma dos pagamentos bater com o total.
    status: "A_PAGAR",
  });
  redirect(back);
}

export async function updateVisaAction(tripId: string, travelerId: string, visaId: string, formData: FormData) {
  const { trip } = await requireTripAccess(tripId, { write: true });
  const realTravelerId = travelerId === "owner" ? null : travelerId;
  const back = travelerHubPath(tripId, realTravelerId);

  const [visa] = await db.select().from(t.travelVisas).where(and(eq(t.travelVisas.id, visaId), eq(t.travelVisas.tripId, tripId))).limit(1);
  if (!visa) fail(back, "Visto não encontrado.");

  const v = await parseVisaValues(trip.ownerId, formData, back);
  const attachmentDocumentId = await attachmentFromForm({
    tripId,
    formData,
    fileField: "attachment",
    removeField: "removeAttachment",
    doc: { type: "VISA", title: `Visto — ${v.name}` },
    back,
    current: visa.attachmentDocumentId,
  });

  await db.update(t.travelVisas).set({ ...v, attachmentDocumentId }).where(eq(t.travelVisas.id, visaId));
  // O valor pode ter mudado — recalcula se ainda bate com os pagamentos já lançados.
  await recomputeStatus("TRAVEL_VISA", visaId);
  redirect(back);
}

export async function deleteVisaAction(tripId: string, travelerId: string, visaId: string) {
  await requireTripAccess(tripId, { write: true });
  const realTravelerId = travelerId === "owner" ? null : travelerId;
  const back = travelerHubPath(tripId, realTravelerId);

  await db.delete(t.travelVisas).where(and(eq(t.travelVisas.id, visaId), eq(t.travelVisas.tripId, tripId)));
  await deletePaymentsFor("TRAVEL_VISA", visaId);
  redirect(back);
}
