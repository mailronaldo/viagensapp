import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { ArrowLeft, Pencil } from "lucide-react";
import { db, t } from "@/db";
import { requireTripAccess } from "@/lib/access";
import { StopPropagationSpan } from "@/components/StopPropagationSpan";
import { formatDateTime, formatMoney, nowWallClockIn } from "@/lib/format";
import { getTripCities, listNeighborhoodsForCities } from "@/services/cities";
import { listBookingTypes, listPassTypes } from "@/services/catalogs";
import { getBookingPassUsages, listAvailablePassesForBooking } from "@/services/passes";
import { listClientCurrencyCodes } from "@/services/currencies";
import { listTripTravelerOptions } from "@/services/trip-travelers";
import { listBookingVouchers } from "@/services/transport-vouchers";
import { listBookingLegs } from "@/services/booking-legs";
import { listBookingSeats } from "@/services/booking-seats";
import { listBookingBaggages } from "@/services/booking-baggages";
import { listPayments } from "@/services/payments";
import { deleteBookingAction, updateBookingAction } from "@/app/actions/bookings";
import { addVoucherAction, deleteVoucherAction, updateVoucherAction } from "@/app/actions/transport-vouchers";
import { addLegAction, deleteLegAction, updateLegAction } from "@/app/actions/booking-legs";
import { addSeatAction, deleteSeatAction, updateSeatAction } from "@/app/actions/booking-seats";
import { addBaggageAction, deleteBaggageAction, updateBaggageAction } from "@/app/actions/booking-baggages";
import {
  removeBookingPassUsageAction,
  updatePassFromBookingAction,
  useBookingPassAction,
} from "@/app/actions/passes";
import { addPaymentAction, updatePaymentAction } from "@/app/actions/payments";
import {
  BookingBaggageFields,
  BookingFields,
  BookingSeatFields,
  LegFields,
  PassFields,
  PaymentFields,
  PaymentList,
  TransportVoucherFields,
  legOptionLabel,
} from "@/components/TripFields";
import { SavedModal } from "@/components/SavedModal";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { AddPanel, Card, EmptyState, ErrorBanner, Tag, btnGhost, btnPrimary } from "@/components/ui";
import { VALUE_STATUS_LABEL, VALUE_STATUS_TONE, VOUCHER_CHECK_IN_STATUS_LABEL, VOUCHER_CHECK_IN_STATUS_TONE } from "@/lib/labels";

export const metadata = { title: "Editar transporte" };

export default async function EditBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; bookingId: string }>;
  searchParams: Promise<{ error?: string; saved?: string; day?: string }>;
}) {
  const { id, bookingId } = await params;
  const { error, saved, day } = await searchParams;
  const { trip, canWrite } = await requireTripAccess(id);
  if (!canWrite) redirect(`/trips/${id}/transports`);
  const cancelHref = day ? `/trips/${id}/itinerary/day/${day}` : `/trips/${id}/transports`;

  const [booking] = await db
    .select()
    .from(t.bookings)
    .where(and(eq(t.bookings.id, bookingId), eq(t.bookings.tripId, trip.id)))
    .limit(1);
  if (!booking) notFound();

  const [cities, types, currencies, travelerOptions, [owner], passTypes, availablePasses, passUsages] = await Promise.all([
    getTripCities(trip.id),
    listBookingTypes(),
    listClientCurrencyCodes(trip.ownerId),
    listTripTravelerOptions(trip),
    db.select({ name: t.users.name }).from(t.users).where(eq(t.users.id, trip.ownerId)).limit(1),
    listPassTypes(),
    listAvailablePassesForBooking(trip.id, bookingId),
    getBookingPassUsages(bookingId),
  ]);
  const neighborhoods = await listNeighborhoodsForCities(cities.map((c) => c.id));
  const legs = await listBookingLegs(bookingId);
  const legIds = legs.map((leg) => leg.id);
  const [seats, baggages] = await Promise.all([listBookingSeats(legIds), listBookingBaggages(legIds)]);
  const legLabelById = new Map(legs.map((leg, i) => [leg.id, legOptionLabel(leg, i)]));
  const vouchers = await listBookingVouchers(bookingId, owner?.name ?? "Dono");
  const voucherDocIds = vouchers
    .flatMap((v) => [v.voucherDocumentId, v.boardingPassDocumentId])
    .filter((docId): docId is string => !!docId);
  const voucherDocs = voucherDocIds.length
    ? await db.select({ id: t.documents.id, fileName: t.documents.fileName }).from(t.documents).where(inArray(t.documents.id, voucherDocIds))
    : [];
  const voucherDocById = new Map(voucherDocs.map((d) => [d.id, d.fileName]));
  const passAttachmentIds = passUsages.map((u) => u.pass.attachmentDocumentId).filter((docId): docId is string => !!docId);
  const passAttachments = passAttachmentIds.length
    ? await db.select({ id: t.documents.id, fileName: t.documents.fileName }).from(t.documents).where(inArray(t.documents.id, passAttachmentIds))
    : [];
  const passAttachmentById = new Map(passAttachments.map((d) => [d.id, d.fileName]));
  const bookingAttachment = booking.attachmentDocumentId
    ? await db
        .select({ fileName: t.documents.fileName })
        .from(t.documents)
        .where(eq(t.documents.id, booking.attachmentDocumentId))
        .limit(1)
        .then(([doc]) => (doc ? { name: doc.fileName, href: `/api/files/${trip.id}/${booking.attachmentDocumentId}` } : null))
    : null;
  const seatAttachmentIds = seats.map((s) => s.attachmentDocumentId).filter((docId): docId is string => !!docId);
  const seatAttachments = seatAttachmentIds.length
    ? await db.select({ id: t.documents.id, fileName: t.documents.fileName }).from(t.documents).where(inArray(t.documents.id, seatAttachmentIds))
    : [];
  const seatAttachmentById = new Map(seatAttachments.map((d) => [d.id, d.fileName]));
  const usedTravelerIds = new Set(vouchers.filter((v) => !v.isGroup).map((v) => v.travelerId));
  const availableTravelerOptions = travelerOptions.filter((tr) => !usedTravelerIds.has(tr.id));
  const groupVoucherExists = vouchers.some((v) => v.isGroup);
  // Quem tem um passe vinculado a este transporte também tem direito a assento/bagagem,
  // mesmo sem voucher — o passe cobre só o viajante dono dele (sem noção de "grupo").
  const passTravelerIds = new Set(passUsages.map((u) => u.pass.travelerId));
  const travelerPayerName = new Map(travelerOptions.map((tr) => [tr.id ?? "owner", tr.name]));
  const voucherPaymentsByVoucher = new Map(
    await Promise.all(vouchers.map(async (v) => [v.id, await listPayments("TRANSPORT_VOUCHER", v.id)] as const)),
  );
  const seatPaymentsBySeat = new Map(await Promise.all(seats.map(async (s) => [s.id, await listPayments("BOOKING_SEAT", s.id)] as const)));
  const editBack = `/trips/${trip.id}/transports/${booking.id}${day ? `?day=${day}` : ""}`;

  // "Aguardando"/"liberado" são calculados pelo check-in de cada trecho — liberado assim que
  // o de QUALQUER trecho já tiver aberto. Só "realizado" é marcado manualmente (ver
  // TransportVoucherFields/updateVoucherAction).
  const now = nowWallClockIn(trip.timezone);
  const checkInDisplayStatus: "AGUARDANDO_ABERTURA" | "LIBERADO" = legs.some((leg) => leg.checkInAt && leg.checkInAt <= now)
    ? "LIBERADO"
    : "AGUARDANDO_ABERTURA";
  const effectiveCheckInStatus = (v: { checkInStatus: string }) =>
    v.checkInStatus === "CONCLUIDO" ? "CONCLUIDO" : checkInDisplayStatus;

  // Assentos/bagagens só fazem sentido pra quem já tem voucher ou passe deste transporte
  // (voucher do grupo cobre todo mundo; senão, só quem tem voucher individual ou passe) — e,
  // dentro desses, só pra quem ainda não tem o lançamento em todos os trechos aplicáveis.
  const voucherEligibleTravelers = groupVoucherExists
    ? travelerOptions
    : travelerOptions.filter((tr) => usedTravelerIds.has(tr.id) || passTravelerIds.has(tr.id));

  const seatsByTraveler = new Map<string | null, Set<string>>();
  for (const s of seats) seatsByTraveler.set(s.travelerId, (seatsByTraveler.get(s.travelerId) ?? new Set()).add(s.bookingLegId));
  // Mesmo critério da bagagem: só exclui quem já tem assento em todos os trechos (o conflito de
  // trecho+viajante específico ainda é pego pelo try/catch do action, no envio do formulário).
  const seatAvailableTravelers = voucherEligibleTravelers.filter((tr) => (seatsByTraveler.get(tr.id)?.size ?? 0) < legIds.length);

  const baggagesByTraveler = new Map<string | null, Set<string>>();
  for (const bg of baggages) baggagesByTraveler.set(bg.travelerId, (baggagesByTraveler.get(bg.travelerId) ?? new Set()).add(bg.bookingLegId));
  const baggageAvailableTravelers = voucherEligibleTravelers.filter((tr) => (baggagesByTraveler.get(tr.id)?.size ?? 0) < legIds.length);

  return (
    <div className="mx-auto max-w-3xl">
      {saved === "1" && (
        <SavedModal
          key={saved}
          show
          title="Transporte salvo ✓"
          body="As alterações do transporte foram salvas."
          cleanUrl={`/trips/${trip.id}/transports/${booking.id}${day ? `?day=${day}` : ""}`}
        />
      )}
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-medium">Editar transporte</h2>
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
              label="Excluir transporte"
              confirmTitle="Excluir este transporte?"
              confirmDescription="Isso remove o transporte e o voucher anexado a ele. Não dá pra desfazer."
              deleteAction={deleteBookingAction.bind(null, trip.id, booking.id)}
            />
          </div>
        </div>
        <ErrorBanner message={error} />
        <form action={updateBookingAction.bind(null, trip.id, booking.id)} className="grid gap-3 sm:grid-cols-6">
          <input type="hidden" name="day" value={day ?? ""} />
          <BookingFields cities={cities} types={types} neighborhoods={neighborhoods} booking={booking} legs={legs} attachment={bookingAttachment} />
          <div className="flex gap-2 sm:col-span-6">
            <button className={btnPrimary}>Salvar alterações</button>
            <Link href={cancelHref} className={btnGhost}>
              Cancelar
            </Link>
          </div>
        </form>
      </Card>

      {booking.tripType === "MULTI_LEG" && (
        <div className="mt-6">
          <AddPanel title={`Trechos${legs.length > 0 ? ` (${legs.length})` : ""}`} defaultOpen={legs.length === 0}>
            {legs.length > 0 && (
              <ul className="mb-4 space-y-2">
                {legs.map((leg, i) => (
                  <li key={leg.id} className="rounded-lg border border-slate-200">
                    <details className="group">
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium">
                            Trecho {i + 1}
                            {leg.code ? <span className="font-normal text-slate-500"> — {leg.code}</span> : null}
                          </p>
                          <p className="text-xs text-slate-500">
                            {[leg.originLocation, leg.originAt ? formatDateTime(leg.originAt) : null].filter(Boolean).join(" · ") || "Origem não definida"}
                            {" → "}
                            {[leg.destinationLocation, leg.destinationAt ? formatDateTime(leg.destinationAt) : null].filter(Boolean).join(" · ") ||
                              "Destino não definido"}
                            {leg.checkInAt ? ` · check-in ${formatDateTime(leg.checkInAt)}` : ""}
                          </p>
                        </div>
                        <span className="flex shrink-0 items-center gap-1">
                          <Pencil className="size-4 text-slate-400" aria-hidden />
                          <ConfirmDeleteButton
                            label="Excluir"
                            confirmTitle="Excluir este trecho?"
                            confirmDescription="Isso remove este trecho do transporte."
                            deleteAction={deleteLegAction.bind(null, trip.id, booking.id, leg.id)}
                            size="sm"
                          />
                        </span>
                      </summary>
                      <div className="border-t border-slate-100 p-3">
                        <form action={updateLegAction.bind(null, trip.id, booking.id, leg.id)} className="grid gap-3 sm:grid-cols-6">
                          <LegFields cities={cities} neighborhoods={neighborhoods} leg={leg} />
                          <div className="sm:col-span-6">
                            <button className={btnPrimary}>Salvar trecho</button>
                          </div>
                        </form>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
            <form action={addLegAction.bind(null, trip.id, booking.id)} className="grid gap-3 sm:grid-cols-6">
              <LegFields cities={cities} neighborhoods={neighborhoods} />
              <div className="sm:col-span-6">
                <button className={btnPrimary}>Adicionar trecho</button>
              </div>
            </form>
          </AddPanel>
        </div>
      )}

      <div className="mt-6">
        <AddPanel title={`Voucher${vouchers.length > 0 ? ` (${vouchers.length})` : ""}`} defaultOpen={vouchers.length === 0}>
          {vouchers.length > 0 && (
            <ul className="mb-4 space-y-2">
              {vouchers.map((v) => (
                <li key={v.id} className="rounded-lg border border-slate-200">
                  <details className="group">
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">{v.scopeLabel}</p>
                        <p className="text-xs text-slate-500">
                          {[
                            v.provider,
                            v.reservationCode && `cód. ${v.reservationCode}`,
                            v.ticketNumber && `ticket ${v.ticketNumber}`,
                            v.price ? formatMoney(v.price, v.currency ?? "BRL") : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "Sem detalhes"}
                        </p>
                        <p className="text-xs text-slate-500">
                          Cartão de embarque:{" "}
                          {v.boardingPassDocumentId ? (
                            <StopPropagationSpan>
                              <a
                                href={`/api/files/${trip.id}/${v.boardingPassDocumentId}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-brand-700 hover:underline"
                              >
                                📎 {voucherDocById.get(v.boardingPassDocumentId) ?? "ver anexo"}
                              </a>
                            </StopPropagationSpan>
                          ) : (
                            "não encontrado"
                          )}
                        </p>
                      </div>
                      <span className="flex items-center gap-3">
                        <Tag tone={VOUCHER_CHECK_IN_STATUS_TONE[effectiveCheckInStatus(v)]}>{VOUCHER_CHECK_IN_STATUS_LABEL[effectiveCheckInStatus(v)]}</Tag>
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
                          confirmDescription="Isso remove este voucher de custo do transporte."
                          deleteAction={deleteVoucherAction.bind(null, trip.id, booking.id, v.id)}
                          size="sm"
                        />
                      </div>
                      <form action={updateVoucherAction.bind(null, trip.id, booking.id, v.id)} className="grid gap-3 sm:grid-cols-6">
                        <TransportVoucherFields
                          trip={trip}
                          travelers={travelerOptions}
                          currencies={currencies}
                          voucher={v}
                          scopeLabel={v.scopeLabel}
                          attachment={
                            v.voucherDocumentId
                              ? { name: voucherDocById.get(v.voucherDocumentId) ?? "voucher", href: `/api/files/${trip.id}/${v.voucherDocumentId}` }
                              : null
                          }
                          boardingPassAttachment={
                            v.boardingPassDocumentId
                              ? { name: voucherDocById.get(v.boardingPassDocumentId) ?? "cartão de embarque", href: `/api/files/${trip.id}/${v.boardingPassDocumentId}` }
                              : null
                          }
                          checkInDisplayStatus={checkInDisplayStatus}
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
                          editAction={(paymentId) => updatePaymentAction.bind(null, trip.id, "TRANSPORT_VOUCHER", v.id, paymentId, editBack)}
                        />
                        <form action={addPaymentAction.bind(null, trip.id, "TRANSPORT_VOUCHER", v.id, editBack)} className="grid gap-3 sm:grid-cols-6">
                          <PaymentFields
                            travelers={travelerOptions}
                            currency={v.currency ?? trip.baseCurrency}
                            defaultCostWho={v.isGroup ? "group" : v.travelerId ?? "owner"}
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
          {!groupVoucherExists || availableTravelerOptions.length > 0 ? (
            <form action={addVoucherAction.bind(null, trip.id, booking.id)} className="grid gap-3 sm:grid-cols-6">
              <TransportVoucherFields
                trip={trip}
                travelers={availableTravelerOptions}
                currencies={currencies}
                allowGroup={!groupVoucherExists}
                checkInDisplayStatus={checkInDisplayStatus}
              />
              <div className="sm:col-span-6">
                <button className={btnPrimary}>Adicionar voucher</button>
              </div>
            </form>
          ) : (
            <EmptyState>Já existe um voucher do grupo e de cada viajante deste transporte.</EmptyState>
          )}
        </AddPanel>
      </div>

      <div className="mt-6">
        <AddPanel title={`Assentos${seats.length > 0 ? ` (${seats.length})` : ""}`} defaultOpen={false}>
          {legs.length === 0 ? (
            <EmptyState>Adicione um trecho no painel “Trechos” antes de lançar assentos.</EmptyState>
          ) : (
            <>
              {seats.length > 0 && (
                <ul className="mb-4 space-y-2">
                  {seats.map((s) => (
                    <li key={s.id} className="rounded-lg border border-slate-200">
                      <details className="group">
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium">
                              {s.seat}
                              {s.price ? <span className="font-normal text-slate-500"> · {formatMoney(s.price, s.currency ?? "BRL")}</span> : null}
                            </p>
                            <p className="text-xs text-slate-500">
                              {legLabelById.get(s.bookingLegId) ?? "Trecho"} · {travelerPayerName.get(s.travelerId ?? "owner") ?? "Viajante removido"}
                              {s.details ? ` · ${s.details}` : ""}
                            </p>
                          </div>
                          <span className="flex items-center gap-3">
                            {s.price && <Tag tone={VALUE_STATUS_TONE[s.status]}>{VALUE_STATUS_LABEL[s.status]}</Tag>}
                            <span className="flex shrink-0 items-center gap-1">
                              <Pencil className="size-4 text-slate-400" aria-hidden />
                              <ConfirmDeleteButton
                                label="Excluir"
                                confirmTitle="Excluir este assento?"
                                confirmDescription="Isso remove este assento lançado e os pagamentos dele."
                                deleteAction={deleteSeatAction.bind(null, trip.id, booking.id, s.id)}
                                size="sm"
                              />
                            </span>
                          </span>
                        </summary>
                        <div className="border-t border-slate-100 p-3">
                          <form action={updateSeatAction.bind(null, trip.id, booking.id, s.id)} className="grid gap-3 sm:grid-cols-6">
                            <BookingSeatFields
                              trip={trip}
                              legs={legs}
                              travelers={travelerOptions}
                              currencies={currencies}
                              seat={{
                                legLabel: legLabelById.get(s.bookingLegId) ?? "Trecho",
                                travelerName: travelerPayerName.get(s.travelerId ?? "owner") ?? "Viajante removido",
                                seat: s.seat,
                                price: s.price,
                                currency: s.currency,
                                details: s.details,
                              }}
                              attachment={
                                s.attachmentDocumentId
                                  ? { name: seatAttachmentById.get(s.attachmentDocumentId) ?? "anexo", href: `/api/files/${trip.id}/${s.attachmentDocumentId}` }
                                  : null
                              }
                            />
                            <div className="sm:col-span-6">
                              <button className={btnPrimary}>Salvar assento</button>
                            </div>
                          </form>
                          {s.price && (
                            <div className="mt-4 border-t border-slate-100 pt-3">
                              <p className="mb-2 text-xs font-medium text-slate-600">
                                Pagamentos{(seatPaymentsBySeat.get(s.id)?.length ?? 0) > 0 ? ` (${seatPaymentsBySeat.get(s.id)!.length})` : ""}
                              </p>
                              <PaymentList
                                payments={seatPaymentsBySeat.get(s.id) ?? []}
                                travelerName={travelerPayerName}
                                travelers={travelerOptions}
                                currency={s.currency ?? trip.baseCurrency}
                                editAction={(paymentId) => updatePaymentAction.bind(null, trip.id, "BOOKING_SEAT", s.id, paymentId, editBack)}
                              />
                              <form action={addPaymentAction.bind(null, trip.id, "BOOKING_SEAT", s.id, editBack)} className="grid gap-3 sm:grid-cols-6">
                                <PaymentFields
                                  travelers={travelerOptions}
                                  currency={s.currency ?? trip.baseCurrency}
                                  defaultCostWho={s.travelerId ?? "owner"}
                                />
                                <div className="sm:col-span-6">
                                  <button className={btnPrimary}>Lançar pagamento</button>
                                </div>
                              </form>
                            </div>
                          )}
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              )}
              {seatAvailableTravelers.length > 0 ? (
                <form action={addSeatAction.bind(null, trip.id, booking.id)} className="grid gap-3 sm:grid-cols-6">
                  <BookingSeatFields trip={trip} legs={legs} travelers={seatAvailableTravelers} currencies={currencies} />
                  <div className="sm:col-span-6">
                    <button className={btnPrimary}>Adicionar assento</button>
                  </div>
                </form>
              ) : (
                <EmptyState>
                  {voucherEligibleTravelers.length === 0
                    ? "Nenhum viajante com voucher ou passe deste transporte ainda. Adicione um voucher ou vincule um passe primeiro."
                    : "Todos os viajantes com voucher já têm assento cadastrado."}
                </EmptyState>
              )}
            </>
          )}
        </AddPanel>
      </div>

      <div className="mt-6">
        <AddPanel title={`Bagagens${baggages.length > 0 ? ` (${baggages.length})` : ""}`} defaultOpen={false}>
          {legs.length === 0 ? (
            <EmptyState>Adicione um trecho no painel “Trechos” antes de lançar bagagens.</EmptyState>
          ) : (
            <>
              {baggages.length > 0 && (
                <ul className="mb-4 space-y-2">
                  {baggages.map((bg) => (
                    <li key={bg.id} className="rounded-lg border border-slate-200">
                      <details className="group">
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium">
                              {travelerPayerName.get(bg.travelerId ?? "owner") ?? "Viajante removido"}
                              {bg.requiresLuggageTag ? <span className="font-normal text-amber-700"> · 🏷️ etiqueta obrigatória</span> : null}
                            </p>
                            <p className="text-xs text-slate-500">
                              {legLabelById.get(bg.bookingLegId) ?? "Trecho"} ·{" "}
                              {[
                                bg.bagIncluded ? "Bolsa/mochila" : null,
                                bg.smallSuitcaseIncluded ? "Mala pequena" : null,
                                bg.checkedSuitcaseCount > 0 ? `${bg.checkedSuitcaseCount}x mala despachada 23kg` : null,
                                bg.checkedSuitcase32Count > 0 ? `${bg.checkedSuitcase32Count}x mala despachada 32kg` : null,
                              ]
                                .filter(Boolean)
                                .join(" · ") || "Sem bagagem incluída"}
                              {bg.details ? ` · ${bg.details}` : ""}
                            </p>
                          </div>
                          <span className="flex shrink-0 items-center gap-1">
                            <Pencil className="size-4 text-slate-400" aria-hidden />
                            <ConfirmDeleteButton
                              label="Excluir"
                              confirmTitle="Excluir esta bagagem?"
                              confirmDescription="Isso remove este lançamento de bagagem."
                              deleteAction={deleteBaggageAction.bind(null, trip.id, booking.id, bg.id)}
                              size="sm"
                            />
                          </span>
                        </summary>
                        <div className="border-t border-slate-100 p-3">
                          <form action={updateBaggageAction.bind(null, trip.id, booking.id, bg.id)} className="grid gap-3 sm:grid-cols-6">
                            <BookingBaggageFields
                              legs={legs}
                              travelers={travelerOptions}
                              baggage={{
                                legLabel: legLabelById.get(bg.bookingLegId) ?? "Trecho",
                                travelerName: travelerPayerName.get(bg.travelerId ?? "owner") ?? "Viajante removido",
                                bagIncluded: bg.bagIncluded,
                                smallSuitcaseIncluded: bg.smallSuitcaseIncluded,
                                checkedSuitcaseCount: bg.checkedSuitcaseCount,
                                checkedSuitcase32Count: bg.checkedSuitcase32Count,
                                requiresLuggageTag: bg.requiresLuggageTag,
                                details: bg.details,
                              }}
                            />
                            <div className="sm:col-span-6">
                              <button className={btnPrimary}>Salvar bagagem</button>
                            </div>
                          </form>
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              )}
              {baggageAvailableTravelers.length > 0 ? (
                <form action={addBaggageAction.bind(null, trip.id, booking.id)} className="grid gap-3 sm:grid-cols-6">
                  <BookingBaggageFields legs={legs} travelers={baggageAvailableTravelers} />
                  <div className="sm:col-span-6">
                    <button className={btnPrimary}>Adicionar bagagem</button>
                  </div>
                </form>
              ) : (
                <EmptyState>
                  {voucherEligibleTravelers.length === 0
                    ? "Nenhum viajante com voucher ou passe deste transporte ainda. Adicione um voucher ou vincule um passe primeiro."
                    : "Todos os viajantes com voucher já têm bagagem cadastrada em todos os trechos."}
                </EmptyState>
              )}
            </>
          )}
        </AddPanel>
      </div>

      <div className="mt-6">
        <AddPanel title={`Passe${passUsages.length > 0 ? ` (${passUsages.length})` : ""}`} defaultOpen={false}>
          {passUsages.length > 0 && (
            <ul className="mb-4 space-y-2">
              {passUsages.map((u) => (
                <li key={u.usage.id} className="rounded-lg border border-slate-200">
                  <details className="group">
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">{u.pass.name}</p>
                        <p className="text-xs text-slate-500">
                          {u.travelerName ?? "Dono da viagem"} · uso {u.usedCount} de {u.pass.maxUses ?? "∞"}
                        </p>
                      </div>
                      <span className="flex shrink-0 items-center gap-1">
                        <Pencil className="size-4 text-slate-400" aria-hidden />
                        <ConfirmDeleteButton
                          label="Remover uso"
                          confirmTitle="Remover este uso do passe?"
                          confirmDescription="O passe volta a ter essa vaga disponível."
                          deleteAction={removeBookingPassUsageAction.bind(null, trip.id, booking.id, u.usage.id)}
                          size="sm"
                        />
                      </span>
                    </summary>
                    <div className="border-t border-slate-100 p-3">
                      <form action={updatePassFromBookingAction.bind(null, trip.id, booking.id, u.pass.id)} className="grid gap-3 sm:grid-cols-6">
                        <PassFields
                          trip={trip}
                          currencies={currencies}
                          passTypes={passTypes}
                          pass={u.pass}
                          attachment={
                            u.pass.attachmentDocumentId
                              ? { name: passAttachmentById.get(u.pass.attachmentDocumentId) ?? "anexo", href: `/api/files/${trip.id}/${u.pass.attachmentDocumentId}` }
                              : null
                          }
                        />
                        <div className="sm:col-span-6">
                          <button className={btnPrimary}>Salvar passe</button>
                        </div>
                      </form>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
          {availablePasses.length === 0 ? (
            <EmptyState>Nenhum passe de transporte disponível. Cadastre um na página do viajante.</EmptyState>
          ) : (
            <form action={useBookingPassAction.bind(null, trip.id, booking.id)} className="flex flex-wrap items-end gap-3">
              <select name="passId" required className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-ring/15">
                <option value="">Selecione…</option>
                {availablePasses.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.travelerName ?? "dono da viagem"} ({p.usedCount}/{p.maxUses ?? "∞"})
                  </option>
                ))}
              </select>
              <button className={btnPrimary}>Usar passe neste transporte</button>
            </form>
          )}
        </AddPanel>
      </div>
    </div>
  );
}
