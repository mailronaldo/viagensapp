import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { ArrowLeft, ExternalLink, FileDown } from "lucide-react";
import { db, t } from "@/db";
import { requireTripAccess } from "@/lib/access";
import { formatDateTime, formatMoney, nowWallClockIn } from "@/lib/format";
import { listBookingTypes, toNameMap } from "@/services/catalogs";
import { listTripTravelerOptions } from "@/services/trip-travelers";
import { listBookingVouchers } from "@/services/transport-vouchers";
import { listBookingLegs } from "@/services/booking-legs";
import { listBookingSeats } from "@/services/booking-seats";
import { listBookingBaggages } from "@/services/booking-baggages";
import { legOptionLabel } from "@/components/TripFields";
import { Card, Tag } from "@/components/ui";
import { TRIP_TYPE_LABEL, VOUCHER_CHECK_IN_STATUS_LABEL, VOUCHER_CHECK_IN_STATUS_TONE } from "@/lib/labels";

export const metadata = { title: "Detalhes do transporte" };

export default async function TransportDetailsPage({ params }: { params: Promise<{ id: string; bookingId: string }> }) {
  const { id, bookingId } = await params;
  const { trip } = await requireTripAccess(id);

  const [booking] = await db
    .select()
    .from(t.bookings)
    .where(and(eq(t.bookings.id, bookingId), eq(t.bookings.tripId, trip.id)))
    .limit(1);
  if (!booking) notFound();

  const [types, travelerOptions, [owner]] = await Promise.all([
    listBookingTypes(),
    listTripTravelerOptions(trip),
    db.select({ name: t.users.name }).from(t.users).where(eq(t.users.id, trip.ownerId)).limit(1),
  ]);
  const typeName = toNameMap(types);
  const legs = await listBookingLegs(bookingId);
  const legIds = legs.map((leg) => leg.id);
  const [seats, baggages] = await Promise.all([listBookingSeats(legIds), listBookingBaggages(legIds)]);
  const vouchers = await listBookingVouchers(bookingId, owner?.name ?? "Dono");
  const voucherDocIds = vouchers.flatMap((v) => [v.voucherDocumentId, v.boardingPassDocumentId]).filter((docId): docId is string => !!docId);
  const voucherDocs = voucherDocIds.length
    ? await db.select({ id: t.documents.id, fileName: t.documents.fileName }).from(t.documents).where(inArray(t.documents.id, voucherDocIds))
    : [];
  const voucherDocById = new Map(voucherDocs.map((d) => [d.id, d.fileName]));

  const now = nowWallClockIn(trip.timezone);
  const checkInDisplayStatus: "AGUARDANDO_ABERTURA" | "LIBERADO" = legs.some((leg) => leg.checkInAt && leg.checkInAt <= now)
    ? "LIBERADO"
    : "AGUARDANDO_ABERTURA";
  const effectiveCheckInStatus = (v: { checkInStatus: string }) =>
    v.checkInStatus === "CONCLUIDO" ? "CONCLUIDO" : checkInDisplayStatus;

  const groupVoucher = vouchers.find((v) => v.isGroup);
  const providers = new Set(vouchers.map((v) => v.provider).filter(Boolean));
  const fornecedor = providers.size === 1 ? [...providers][0] : providers.size > 1 ? "Varia por viajante" : null;

  const costByCurrency = new Map<string, number>();
  for (const v of vouchers) {
    if (!v.price) continue;
    const currency = v.currency ?? trip.baseCurrency;
    costByCurrency.set(currency, (costByCurrency.get(currency) ?? 0) + Number(v.price));
  }
  for (const s of seats) {
    if (!s.price) continue;
    const currency = s.currency ?? trip.baseCurrency;
    costByCurrency.set(currency, (costByCurrency.get(currency) ?? 0) + Number(s.price));
  }

  const outboundLeg = legs[0];
  const returnLeg = legs.length > 1 ? legs[legs.length - 1] : null;

  const seatsByTraveler = new Map<
    string | null,
    { legId: string; seat: string; price: string | null; currency: string | null; requiresLuggageTag: boolean; details: string | null }[]
  >();
  for (const s of seats)
    seatsByTraveler.set(s.travelerId, [
      ...(seatsByTraveler.get(s.travelerId) ?? []),
      { legId: s.bookingLegId, seat: s.seat, price: s.price, currency: s.currency, requiresLuggageTag: s.requiresLuggageTag, details: s.details },
    ]);
  const baggagesByTraveler = new Map<string | null, (typeof baggages)[number][]>();
  for (const bg of baggages) baggagesByTraveler.set(bg.travelerId, [...(baggagesByTraveler.get(bg.travelerId) ?? []), bg]);
  const voucherByTraveler = new Map(vouchers.filter((v) => !v.isGroup).map((v) => [v.travelerId, v]));
  const usedTravelerIds = new Set(vouchers.filter((v) => !v.isGroup).map((v) => v.travelerId));
  const voucherEligibleTravelers = groupVoucher ? travelerOptions : travelerOptions.filter((tr) => usedTravelerIds.has(tr.id));
  const legLabelById = new Map(legs.map((leg, i) => [leg.id, legOptionLabel(leg, i)]));

  const describeLeg = (leg?: (typeof legs)[number]) =>
    !leg
      ? null
      : {
          route: [leg.originLocation, leg.destinationLocation].filter(Boolean).join(" → ") || "Sem rota definida",
          originAt: leg.originAt ? formatDateTime(leg.originAt) : null,
          destinationAt: leg.destinationAt ? formatDateTime(leg.destinationAt) : null,
          checkInAt: leg.checkInAt ? formatDateTime(leg.checkInAt) : null,
          code: leg.code,
        };
  const outbound = describeLeg(outboundLeg);
  const returnTrip = describeLeg(returnLeg ?? undefined);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link
          href={`/trips/${trip.id}/transports`}
          aria-label="Voltar"
          title="Voltar"
          className="flex size-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="flex items-center gap-2">
          {booking.managementUrl && (
            <a href={booking.managementUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-sm text-white hover:bg-brand-800">
              <ExternalLink className="size-4" /> Ir para minha viagem
            </a>
          )}
          <form method="POST" action="/api/tools/export-transport">
            <input type="hidden" name="tripId" value={trip.id} />
            <input type="hidden" name="bookingId" value={booking.id} />
            <button
              aria-label="Gerar PDF"
              title="Gerar PDF"
              className="flex size-9 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100"
            >
              <FileDown className="size-4" />
            </button>
          </form>
        </div>
      </div>

      <Card>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h2 className="text-lg font-medium">{booking.title}</h2>
          <span className="text-sm text-slate-500">{typeName[booking.type]}</span>
          {booking.tripType !== "ONE_WAY" && <Tag tone="neutral">{TRIP_TYPE_LABEL[booking.tripType]}</Tag>}
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {booking.provider && (
            <div>
              <dt className="text-xs text-slate-500">Companhia</dt>
              <dd>{booking.provider}</dd>
            </div>
          )}
          {fornecedor && (
            <div>
              <dt className="text-xs text-slate-500">Fornecedor</dt>
              <dd>{fornecedor}</dd>
            </div>
          )}
          {booking.orderNumber && (
            <div>
              <dt className="text-xs text-slate-500">Número do pedido</dt>
              <dd className="font-mono">{booking.orderNumber}</dd>
            </div>
          )}
        </dl>
        {booking.details && <p className="mt-3 text-sm text-slate-600">{booking.details}</p>}
      </Card>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-medium text-slate-500">Custo total</p>
          {costByCurrency.size > 0 ? (
            <ul className="mt-1 space-y-0.5">
              {[...costByCurrency.entries()].map(([currency, amount]) => (
                <li key={currency} className="text-lg font-medium">
                  {formatMoney(amount, currency)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-slate-400">Sem custo lançado</p>
          )}
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Ida</p>
          {outbound ? (
            <>
              <p className="mt-1 text-sm font-medium">{outbound.route}</p>
              {outbound.originAt && <p className="text-xs text-slate-500">Embarque {outbound.originAt}</p>}
              {outbound.destinationAt && <p className="text-xs text-slate-500">Chegada {outbound.destinationAt}</p>}
              {outbound.checkInAt && <p className="text-xs text-slate-500">Check-in a partir de {outbound.checkInAt}</p>}
              {outbound.code && <p className="text-xs text-slate-400">{outbound.code}</p>}
            </>
          ) : (
            <p className="mt-1 text-sm text-slate-400">Sem trecho definido</p>
          )}
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Volta</p>
          {returnTrip ? (
            <>
              <p className="mt-1 text-sm font-medium">{returnTrip.route}</p>
              {returnTrip.originAt && <p className="text-xs text-slate-500">Embarque {returnTrip.originAt}</p>}
              {returnTrip.destinationAt && <p className="text-xs text-slate-500">Chegada {returnTrip.destinationAt}</p>}
              {returnTrip.checkInAt && <p className="text-xs text-slate-500">Check-in a partir de {returnTrip.checkInAt}</p>}
              {returnTrip.code && <p className="text-xs text-slate-400">{returnTrip.code}</p>}
            </>
          ) : (
            <p className="mt-1 text-sm text-slate-400">Somente ida</p>
          )}
        </Card>
      </div>

      <div className="mt-4 space-y-3">
        {voucherEligibleTravelers.map((tr) => {
          const voucher = voucherByTraveler.get(tr.id) ?? groupVoucher;
          const mySeats = seatsByTraveler.get(tr.id) ?? [];
          const myBaggages = baggagesByTraveler.get(tr.id) ?? [];
          return (
            <Card key={tr.id ?? "owner"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-medium">{tr.name}</h3>
                {voucher && (
                  <Tag tone={VOUCHER_CHECK_IN_STATUS_TONE[effectiveCheckInStatus(voucher)]}>{VOUCHER_CHECK_IN_STATUS_LABEL[effectiveCheckInStatus(voucher)]}</Tag>
                )}
              </div>
              {voucher && (
                <p className="mt-1 text-xs text-slate-500">
                  {[
                    voucher.isGroup ? "Voucher do grupo" : "Voucher individual",
                    voucher.reservationCode && `cód. ${voucher.reservationCode}`,
                    voucher.ticketNumber && `ticket ${voucher.ticketNumber}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              {voucher?.voucherDocumentId && (
                <p className="mt-1 text-xs">
                  <a href={`/api/files/${trip.id}/${voucher.voucherDocumentId}`} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                    📎 Voucher: {voucherDocById.get(voucher.voucherDocumentId) ?? "ver anexo"}
                  </a>
                </p>
              )}
              <p className="mt-1 text-xs">
                Cartão de embarque:{" "}
                {voucher?.boardingPassDocumentId ? (
                  <a href={`/api/files/${trip.id}/${voucher.boardingPassDocumentId}`} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                    📎 {voucherDocById.get(voucher.boardingPassDocumentId) ?? "ver anexo"}
                  </a>
                ) : (
                  "não encontrado"
                )}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Assentos:{" "}
                {mySeats.length > 0
                  ? mySeats
                      .map((s) => {
                        const parts = [
                          s.price ? formatMoney(s.price, s.currency ?? "BRL") : null,
                          s.requiresLuggageTag ? "etiqueta obrigatória na bagagem" : null,
                          s.details,
                        ].filter(Boolean);
                        return `${legLabelById.get(s.legId) ?? "Trecho"}: ${s.seat}${parts.length > 0 ? ` (${parts.join(", ")})` : ""}`;
                      })
                      .join(" · ")
                  : "nenhum lançado"}
              </p>
              <p className="text-xs text-slate-500">
                Bagagem:{" "}
                {myBaggages.length > 0
                  ? myBaggages
                      .map((bg) =>
                        [
                          `${legLabelById.get(bg.bookingLegId) ?? "Trecho"}:`,
                          bg.bagIncluded ? "bolsa/mochila" : null,
                          bg.smallSuitcaseIncluded ? "mala pequena" : null,
                          bg.checkedSuitcaseCount > 0 ? `${bg.checkedSuitcaseCount}x despachada 23kg` : null,
                          bg.checkedSuitcase32Count > 0 ? `${bg.checkedSuitcase32Count}x despachada 32kg` : null,
                        ]
                          .filter(Boolean)
                          .join(" "),
                      )
                      .join(" · ")
                  : "nenhuma lançada"}
              </p>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
