import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db, t } from "@/db";
import { requireTripAccess } from "@/lib/access";
import { formatMoney } from "@/lib/format";
import { getTripCities } from "@/services/cities";
import { listLodgingFacilities, listLodgingTypeSubcategories, listLodgingTypes, listMealPlans, listReservationMethods } from "@/services/catalogs";
import { listClientCurrencyCodes } from "@/services/currencies";
import { listTripTravelerOptions } from "@/services/trip-travelers";
import { listLodgingVouchers } from "@/services/lodging-vouchers";
import { listPayments } from "@/services/payments";
import { deleteLodgingAction, updateLodgingAction } from "@/app/actions/lodgings";
import { addVoucherAction, deleteVoucherAction, updateVoucherAction } from "@/app/actions/lodging-vouchers";
import { addPaymentAction, updatePaymentAction } from "@/app/actions/payments";
import { LodgingFields, LodgingVoucherFields, PaymentFields, PaymentList } from "@/components/TripFields";
import { SavedModal } from "@/components/SavedModal";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { AddPanel, Card, ErrorBanner, Tag, btnGhost, btnPrimary } from "@/components/ui";
import { VALUE_STATUS_LABEL, VALUE_STATUS_TONE } from "@/lib/labels";

export const metadata = { title: "Editar hospedagem" };

export default async function EditLodgingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lodgingId: string }>;
  searchParams: Promise<{ error?: string; saved?: string; day?: string }>;
}) {
  const { id, lodgingId } = await params;
  const { error, saved, day } = await searchParams;
  const { trip, canWrite } = await requireTripAccess(id);
  if (!canWrite) redirect(`/trips/${id}/lodgings`);
  const cancelHref = day ? `/trips/${id}/itinerary/day/${day}` : `/trips/${id}/lodgings`;

  const [lodging] = await db
    .select()
    .from(t.lodgings)
    .where(and(eq(t.lodgings.id, lodgingId), eq(t.lodgings.tripId, trip.id)))
    .limit(1);
  if (!lodging) notFound();

  const [cities, types, methods, iconDoc, attachmentDoc, currencies, travelerOptions, subcategories, owner, facilities, mealPlans, facilityLinks] =
    await Promise.all([
      getTripCities(trip.id),
      listLodgingTypes(),
      listReservationMethods(),
      lodging.iconDocumentId
        ? db.select({ fileName: t.documents.fileName }).from(t.documents).where(eq(t.documents.id, lodging.iconDocumentId)).limit(1)
        : Promise.resolve([]),
      lodging.attachmentDocumentId
        ? db.select({ fileName: t.documents.fileName }).from(t.documents).where(eq(t.documents.id, lodging.attachmentDocumentId)).limit(1)
        : Promise.resolve([]),
      listClientCurrencyCodes(trip.ownerId),
      listTripTravelerOptions(trip),
      listLodgingTypeSubcategories(lodging.type),
      db.select({ name: t.users.name }).from(t.users).where(eq(t.users.id, trip.ownerId)).limit(1).then(([o]) => o),
      listLodgingFacilities(),
      listMealPlans(),
      db.select({ facilityId: t.lodgingFacilityLinks.facilityId }).from(t.lodgingFacilityLinks).where(eq(t.lodgingFacilityLinks.lodgingId, lodgingId)),
    ]);
  const iconAttachment = iconDoc[0] ? { name: iconDoc[0].fileName, href: `/api/files/${trip.id}/${lodging.iconDocumentId}` } : null;
  const lodgingAttachment = attachmentDoc[0] ? { name: attachmentDoc[0].fileName, href: `/api/files/${trip.id}/${lodging.attachmentDocumentId}` } : null;
  const facilityIds = facilityLinks.map((l) => l.facilityId);
  const vouchers = await listLodgingVouchers(lodgingId, owner?.name ?? "Dono");
  const voucherDocIds = vouchers
    .flatMap((v) => [v.voucherDocumentId, v.receiptDocumentId])
    .filter((docId): docId is string => !!docId);
  const voucherDocs = voucherDocIds.length
    ? await db.select({ id: t.documents.id, fileName: t.documents.fileName }).from(t.documents).where(inArray(t.documents.id, voucherDocIds))
    : [];
  const voucherDocById = new Map(voucherDocs.map((d) => [d.id, d.fileName]));
  const travelerPayerName = new Map(travelerOptions.map((tr) => [tr.id ?? "owner", tr.name]));
  const voucherPaymentsByVoucher = new Map(
    await Promise.all(vouchers.map(async (v) => [v.id, await listPayments("LODGING_VOUCHER", v.id)] as const)),
  );
  const editBack = `/trips/${trip.id}/lodgings/${lodging.id}${day ? `?day=${day}` : ""}`;

  return (
    <div className="mx-auto max-w-3xl">
      {saved === "1" && (
        <SavedModal
          key={saved}
          show
          title="Hospedagem salva ✓"
          body="As alterações da hospedagem foram salvas."
          cleanUrl={`/trips/${trip.id}/lodgings/${lodging.id}${day ? `?day=${day}` : ""}`}
        />
      )}
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-medium">Editar hospedagem</h2>
          <div className="flex items-center gap-1">
            <Link
              href={cancelHref}
              aria-label="Voltar"
              title="Voltar"
              className="flex size-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
            >
              <ArrowLeft className="size-5" />
            </Link>
            <ConfirmDeleteButton
              label="Excluir hospedagem"
              confirmTitle="Excluir esta hospedagem?"
              confirmDescription="Isso remove a hospedagem e o voucher anexado a ela. Não dá pra desfazer."
              deleteAction={deleteLodgingAction.bind(null, trip.id, lodging.id)}
            />
          </div>
        </div>
        <ErrorBanner message={error} />
        <form action={updateLodgingAction.bind(null, trip.id, lodging.id)} className="grid gap-3 sm:grid-cols-6">
          <input type="hidden" name="day" value={day ?? ""} />
          <LodgingFields
            cities={cities}
            types={types}
            lodging={lodging}
            iconAttachment={iconAttachment}
            attachment={lodgingAttachment}
            facilities={facilities}
            facilityIds={facilityIds}
          />
          <div className="flex gap-2 sm:col-span-6">
            <button className={btnPrimary}>Salvar alterações</button>
            <Link href={cancelHref} className={btnGhost}>
              Cancelar
            </Link>
          </div>
        </form>
      </Card>

      <div className="mt-6">
        <AddPanel title={`Voucher${vouchers.length > 0 ? ` (${vouchers.length})` : ""}`} defaultOpen={vouchers.length === 0}>
          {vouchers.length > 0 && (
            <ul className="mb-4 space-y-2">
              {vouchers.map((v) => (
                <li key={v.id} className="rounded-lg border border-slate-200">
                  <details className="group">
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">{v.name}</p>
                        <p className="text-xs text-slate-500">
                          {[v.scopeLabel, v.subcategoryName, v.price ? formatMoney(v.price, v.currency ?? "BRL") : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <span className="flex items-center gap-3">
                        <Tag tone={VALUE_STATUS_TONE[v.status]}>{VALUE_STATUS_LABEL[v.status]}</Tag>
                        <span className="text-xs text-brand-700 group-open:hidden">editar</span>
                        <span className="hidden text-xs text-brand-700 group-open:inline">fechar</span>
                      </span>
                    </summary>
                    <div className="border-t border-slate-100 p-3">
                      <div className="mb-3 flex items-center justify-end">
                        <ConfirmDeleteButton
                          label="Excluir"
                          confirmTitle="Excluir este voucher?"
                          confirmDescription="Isso remove este voucher de custo da hospedagem."
                          deleteAction={deleteVoucherAction.bind(null, trip.id, lodging.id, v.id)}
                          size="sm"
                        />
                      </div>
                      <form action={updateVoucherAction.bind(null, trip.id, lodging.id, v.id)} className="grid gap-3 sm:grid-cols-6">
                        <LodgingVoucherFields
                          trip={trip}
                          travelers={travelerOptions}
                          currencies={currencies}
                          methods={methods}
                          subcategories={subcategories}
                          voucher={v}
                          travelerIds={v.travelerIds}
                          attachment={
                            v.voucherDocumentId
                              ? { name: voucherDocById.get(v.voucherDocumentId) ?? "voucher", href: `/api/files/${trip.id}/${v.voucherDocumentId}` }
                              : null
                          }
                          receiptAttachment={
                            v.receiptDocumentId
                              ? { name: voucherDocById.get(v.receiptDocumentId) ?? "recibo", href: `/api/files/${trip.id}/${v.receiptDocumentId}` }
                              : null
                          }
                          mealPlans={mealPlans}
                        />
                        <div className="sm:col-span-6">
                          <button className={btnPrimary}>Salvar voucher</button>
                        </div>
                      </form>
                      <div className="mt-4 border-t border-slate-100 pt-3">
                        <p className="mb-2 text-xs font-medium text-slate-600">
                          Pagamentos{(voucherPaymentsByVoucher.get(v.id)?.length ?? 0) > 0 ? ` (${voucherPaymentsByVoucher.get(v.id)!.length})` : ""}
                        </p>
                        <PaymentList
                          payments={voucherPaymentsByVoucher.get(v.id) ?? []}
                          travelerName={travelerPayerName}
                          travelers={travelerOptions}
                          currency={v.currency ?? trip.baseCurrency}
                          editAction={(paymentId) => updatePaymentAction.bind(null, trip.id, "LODGING_VOUCHER", v.id, paymentId, editBack)}
                        />
                        <form action={addPaymentAction.bind(null, trip.id, "LODGING_VOUCHER", v.id, editBack)} className="grid gap-3 sm:grid-cols-6">
                          <PaymentFields
                            travelers={travelerOptions}
                            currency={v.currency ?? trip.baseCurrency}
                            defaultCostWho={v.isGroup ? "group" : v.travelerIds.length === 1 ? v.travelerIds[0] : "group"}
                          />
                          <div className="sm:col-span-6">
                            <button className={btnPrimary}>Lançar pagamento</button>
                          </div>
                        </form>
                      </div>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <form action={addVoucherAction.bind(null, trip.id, lodging.id)} className="grid gap-3 sm:grid-cols-6">
            <LodgingVoucherFields
              trip={trip}
              travelers={travelerOptions}
              currencies={currencies}
              methods={methods}
              subcategories={subcategories}
              mealPlans={mealPlans}
            />
            <div className="sm:col-span-6">
              <button className={btnPrimary}>Adicionar voucher</button>
            </div>
          </form>
        </AddPanel>
      </div>
    </div>
  );
}
