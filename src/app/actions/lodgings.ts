"use server";

import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { requireTripAccess } from "@/lib/access";
import { attachmentFromForm } from "@/lib/attachment";
import { HH_MM, ISO_DATE, fail, str } from "@/lib/form";
import { getLodgingRouteUrls } from "@/services/routes";
import { deletePaymentsFor } from "@/services/payments";

async function parseLodging(tripId: string, formData: FormData, back: string, currentAttachmentDocumentId: string | null) {
  const name = str(formData, "name");
  const type = str(formData, "type") ?? "HOTEL";
  const cityId = str(formData, "cityId");
  const checkInDate = str(formData, "checkInDate");
  const checkOutDate = str(formData, "checkOutDate");
  const checkInTime = str(formData, "checkInTime");
  const checkOutTime = str(formData, "checkOutTime");

  if (!name) fail(back, "Informe o nome da hospedagem.");
  const [lodgingType] = await db.select({ id: t.lodgingTypes.id }).from(t.lodgingTypes).where(eq(t.lodgingTypes.id, type)).limit(1);
  if (!lodgingType) fail(back, "Tipo de hospedagem inválido.");
  if (checkInDate && !ISO_DATE.test(checkInDate)) fail(back, "Data de check-in inválida.");
  if (checkOutDate && !ISO_DATE.test(checkOutDate)) fail(back, "Data de check-out inválida.");
  if (checkInTime && !HH_MM.test(checkInTime)) fail(back, "Hora de check-in inválida.");
  if (checkOutTime && !HH_MM.test(checkOutTime)) fail(back, "Hora de check-out inválida.");
  if (checkInDate && checkOutDate && checkOutDate < checkInDate) {
    fail(back, "O check-out não pode ser antes do check-in.");
  }

  if (!cityId) fail(back, "Selecione a cidade da hospedagem.");
  if (cityId) {
    const [city] = await db
      .select({ id: t.tripCities.cityId })
      .from(t.tripCities)
      .where(and(eq(t.tripCities.cityId, cityId), eq(t.tripCities.tripId, tripId)))
      .limit(1);
    if (!city) fail(back, "Cidade inválida.");
  }

  const attachmentDocumentId = await attachmentFromForm({
    tripId,
    formData,
    fileField: "attachment",
    removeField: "removeAttachment",
    doc: { type: "RECEIPT", title: `Informações — ${name}` },
    back,
    current: currentAttachmentDocumentId,
  });

  const facilityIds = formData.getAll("facilityIds").map((v) => String(v));

  return {
    name,
    type,
    cityId,
    address: str(formData, "address"),
    checkInDate,
    checkInTime,
    checkOutDate,
    checkOutTime,
    websiteUrl: str(formData, "websiteUrl"),
    managementUrl: str(formData, "managementUrl"),
    attachmentDocumentId,
    hostPhone: str(formData, "hostPhone"),
    facilityIds,
    notes: str(formData, "notes"),
  };
}

export async function addLodgingAction(tripId: string, formData: FormData) {
  await requireTripAccess(tripId, { write: true });
  const day = str(formData, "day");
  const back = day ? `/trips/${tripId}/itinerary/day/${day}` : `/trips/${tripId}/lodgings`;
  const { facilityIds, ...v } = await parseLodging(tripId, formData, back, null);
  const iconDocumentId = await attachmentFromForm({
    tripId,
    formData,
    fileField: "icon",
    doc: { type: "RECEIPT", title: `Ícone — ${v.name}` },
    back,
    current: null,
  });
  await db.transaction(async (tx) => {
    const [row] = await tx.insert(t.lodgings).values({ tripId, ...v, iconDocumentId }).returning({ id: t.lodgings.id });
    if (facilityIds.length > 0) {
      await tx.insert(t.lodgingFacilityLinks).values(facilityIds.map((facilityId) => ({ lodgingId: row.id, facilityId })));
    }
  });
  redirect(back);
}

export async function updateLodgingAction(tripId: string, lodgingId: string, formData: FormData) {
  await requireTripAccess(tripId, { write: true });
  const day = str(formData, "day");
  const editUrl = `/trips/${tripId}/lodgings/${lodgingId}`;
  const back = day ? `${editUrl}?day=${day}` : editUrl;
  const [current] = await db
    .select()
    .from(t.lodgings)
    .where(and(eq(t.lodgings.id, lodgingId), eq(t.lodgings.tripId, tripId)))
    .limit(1);
  if (!current) redirect(`/trips/${tripId}/lodgings`);

  const { facilityIds, ...v } = await parseLodging(tripId, formData, back, current.attachmentDocumentId);
  const iconDocumentId = await attachmentFromForm({
    tripId,
    formData,
    fileField: "icon",
    removeField: "removeIcon",
    doc: { type: "RECEIPT", title: `Ícone — ${v.name}` },
    back,
    current: current.iconDocumentId,
  });
  await db.transaction(async (tx) => {
    await tx
      .update(t.lodgings)
      .set({ ...v, iconDocumentId })
      .where(and(eq(t.lodgings.id, lodgingId), eq(t.lodgings.tripId, tripId)));
    await tx.delete(t.lodgingFacilityLinks).where(eq(t.lodgingFacilityLinks.lodgingId, lodgingId));
    if (facilityIds.length > 0) {
      await tx.insert(t.lodgingFacilityLinks).values(facilityIds.map((facilityId) => ({ lodgingId, facilityId })));
    }
  });
  redirect(day ? `/trips/${tripId}/itinerary/day/${day}` : `${back}?saved=1`);
}

export async function deleteLodgingAction(tripId: string, lodgingId: string) {
  await requireTripAccess(tripId, { write: true });
  const voucherIds = (await db.select({ id: t.lodgingVouchers.id }).from(t.lodgingVouchers).where(eq(t.lodgingVouchers.lodgingId, lodgingId))).map(
    (r) => r.id,
  );
  await db
    .delete(t.lodgings)
    .where(and(eq(t.lodgings.id, lodgingId), eq(t.lodgings.tripId, tripId)));
  if (voucherIds.length > 0) await deletePaymentsFor("LODGING_VOUCHER", voucherIds);
  redirect(`/trips/${tripId}/lodgings`);
}

export async function getLodgingRouteLinksAction(tripId: string, lodgingId: string) {
  await requireTripAccess(tripId);
  return getLodgingRouteUrls(tripId, lodgingId);
}
