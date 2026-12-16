import "server-only";
import { eq, and } from "drizzle-orm";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { db, t } from "@/db";
import { formatDateTime, formatMoney } from "@/lib/format";
import { listBookingTypes, toNameMap } from "./catalogs";
import { listTripTravelerOptions } from "./trip-travelers";
import { listBookingVouchers } from "./transport-vouchers";
import { listBookingLegs } from "./booking-legs";
import { listBookingSeats } from "./booking-seats";
import { listBookingBaggages } from "./booking-baggages";
import { legOptionLabel } from "@/components/TripFields";

Font.registerHyphenationCallback((word) => [word]);

type Trip = { id: string; title: string; ownerId: string; ownerIsTraveler: boolean; baseCurrency: string };

const styles = StyleSheet.create({
  page: { padding: 32, fontSize: 10, fontFamily: "Helvetica" },
  title: { fontSize: 18, marginBottom: 4 },
  subtitle: { fontSize: 11, color: "#555", marginBottom: 10 },
  sectionTitle: { fontSize: 12, fontWeight: 700, marginTop: 10, marginBottom: 4 },
  row: { fontSize: 9, color: "#333", marginBottom: 2 },
  travelerBlock: { marginBottom: 8, borderBottom: "1px solid #e5e5e5", paddingBottom: 6 },
  travelerName: { fontSize: 10, fontWeight: 700 },
});

export async function buildTransportExportPdf(trip: Trip, bookingId: string): Promise<Uint8Array> {
  const [booking] = await db
    .select()
    .from(t.bookings)
    .where(and(eq(t.bookings.id, bookingId), eq(t.bookings.tripId, trip.id)))
    .limit(1);
  if (!booking) throw new Error("Transporte não encontrado.");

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
  const groupVoucher = vouchers.find((v) => v.isGroup);
  const voucherByTraveler = new Map(vouchers.filter((v) => !v.isGroup).map((v) => [v.travelerId, v]));
  const usedTravelerIds = new Set(vouchers.filter((v) => !v.isGroup).map((v) => v.travelerId));
  const voucherEligibleTravelers = groupVoucher ? travelerOptions : travelerOptions.filter((tr) => usedTravelerIds.has(tr.id));
  const legLabelById = new Map(legs.map((leg, i) => [leg.id, legOptionLabel(leg, i)]));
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

  const doc = (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>{booking.title}</Text>
        <Text style={styles.subtitle}>
          {typeName[booking.type]} {booking.provider ? `· ${booking.provider}` : ""}
        </Text>
        {booking.orderNumber && <Text style={styles.row}>Pedido: {booking.orderNumber}</Text>}
        {costByCurrency.size > 0 && (
          <Text style={styles.row}>Custo total: {[...costByCurrency.entries()].map(([c, v]) => formatMoney(v, c)).join(" + ")}</Text>
        )}

        <Text style={styles.sectionTitle}>Trechos</Text>
        {legs.length === 0 ? (
          <Text style={styles.row}>Sem trecho definido.</Text>
        ) : (
          legs.map((leg, i) => (
            <Text key={leg.id} style={styles.row}>
              {legLabelById.get(leg.id) ?? `Trecho ${i + 1}`}: {[leg.originLocation, leg.destinationLocation].filter(Boolean).join(" → ")}
              {leg.originAt ? ` · embarque ${formatDateTime(leg.originAt)}` : ""}
              {leg.destinationAt ? ` · chegada ${formatDateTime(leg.destinationAt)}` : ""}
              {leg.checkInAt ? ` · check-in a partir de ${formatDateTime(leg.checkInAt)}` : ""}
            </Text>
          ))
        )}

        <Text style={styles.sectionTitle}>Viajantes</Text>
        {voucherEligibleTravelers.map((tr) => {
          const voucher = voucherByTraveler.get(tr.id) ?? groupVoucher;
          const mySeats = seatsByTraveler.get(tr.id) ?? [];
          const myBaggages = baggagesByTraveler.get(tr.id) ?? [];
          return (
            <View key={tr.id ?? "owner"} style={styles.travelerBlock}>
              <Text style={styles.travelerName}>{tr.name}</Text>
              {voucher && (
                <Text style={styles.row}>
                  {[voucher.reservationCode && `cód. ${voucher.reservationCode}`, voucher.ticketNumber && `ticket ${voucher.ticketNumber}`]
                    .filter(Boolean)
                    .join(" · ") || "Sem dados de voucher"}
                </Text>
              )}
              <Text style={styles.row}>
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
                  : "nenhum"}
              </Text>
              <Text style={styles.row}>
                Bagagem:{" "}
                {myBaggages.length > 0
                  ? myBaggages
                      .map((bg) =>
                        [
                          bg.bagIncluded ? "bolsa/mochila" : null,
                          bg.smallSuitcaseIncluded ? "mala pequena" : null,
                          bg.checkedSuitcaseCount > 0 ? `${bg.checkedSuitcaseCount}x 23kg` : null,
                          bg.checkedSuitcase32Count > 0 ? `${bg.checkedSuitcase32Count}x 32kg` : null,
                        ]
                          .filter(Boolean)
                          .join(" "),
                      )
                      .join(" · ")
                  : "nenhuma"}
              </Text>
            </View>
          );
        })}
      </Page>
    </Document>
  );

  const buffer = await renderToBuffer(doc);
  return new Uint8Array(buffer);
}
