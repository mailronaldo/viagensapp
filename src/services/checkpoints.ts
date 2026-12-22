import "server-only";
import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, t } from "@/db";

const originCity = alias(t.cities, "checkpoints_origin_city");
const destinationCity = alias(t.cities, "checkpoints_destination_city");

const UNDEFINED_CITY = "Cidade não definida";

export type CheckpointTransportEvent = {
  kind: "arrival" | "departure";
  title: string;
  at: string;
  cityName: string;
};

export type CheckpointLodgingStay = {
  id: string;
  name: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  isCheckInDay: boolean;
  isCheckOutDay: boolean;
  /** Cidade da hospedagem difere da cidade calculada pelos transportes nesse dia — provável inconsistência de cadastro. */
  cityMismatch: boolean;
};

export type CheckpointDay = {
  date: string;
  cityId: string | null;
  cityName: string;
  lodgings: CheckpointLodgingStay[];
  transports: CheckpointTransportEvent[];
};

export type CheckpointsReport = {
  days: CheckpointDay[];
  /** Trechos sem nenhuma data (origem e destino em branco) — não entram na sequência por falta de como ordená-los. */
  unscheduledLegsCount: number;
};

function combine(date: string | null, time: string | null): string | null {
  if (!date) return null;
  return `${date} ${time ?? "00:00"}:00`;
}

function addDays(isoDate: string, n: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Relatório "Checkpoints": dia a dia, em qual cidade e hospedagem estamos, e os transportes do dia. */
export async function getCheckpointsReport(tripId: string): Promise<CheckpointsReport> {
  const [trip] = await db.select({ startDate: t.trips.startDate, endDate: t.trips.endDate }).from(t.trips).where(eq(t.trips.id, tripId)).limit(1);
  if (!trip) return { days: [], unscheduledLegsCount: 0 };

  const legRows = await db
    .select({
      leg: t.bookingLegs,
      bookingTitle: t.bookings.title,
      originCityName: originCity.name,
      destinationCityName: destinationCity.name,
    })
    .from(t.bookingLegs)
    .innerJoin(t.bookings, eq(t.bookings.id, t.bookingLegs.bookingId))
    .leftJoin(originCity, eq(originCity.id, t.bookingLegs.originCityId))
    .leftJoin(destinationCity, eq(destinationCity.id, t.bookingLegs.destinationCityId))
    .where(eq(t.bookings.tripId, tripId));

  const scheduled = legRows.filter((r) => r.leg.originAt || r.leg.destinationAt);
  const unscheduledLegsCount = legRows.length - scheduled.length;
  scheduled.sort((a, b) => {
    const ta = a.leg.originAt ?? a.leg.destinationAt ?? "";
    const tb = b.leg.originAt ?? b.leg.destinationAt ?? "";
    return ta.localeCompare(tb);
  });

  const lodgingRows = await db.select().from(t.lodgings).where(eq(t.lodgings.tripId, tripId));

  // Chegadas ordenadas por data, pra achar "em que cidade estamos" em cada dia: a
  // cidade do dia é a da última chegada até aquele dia (no dia em que partimos,
  // ainda estamos na cidade de origem até chegar em outro lugar).
  const arrivals = scheduled
    .filter((r) => r.leg.destinationAt)
    .map((r) => ({
      date: r.leg.destinationAt!.slice(0, 10),
      cityId: r.leg.destinationCityId,
      cityName: r.destinationCityName ?? UNDEFINED_CITY,
    }));
  const firstDeparture = scheduled.find((r) => r.leg.originAt);
  const beforeFirstArrival = firstDeparture
    ? { cityId: firstDeparture.leg.originCityId, cityName: firstDeparture.originCityName ?? UNDEFINED_CITY }
    : null;

  function cityForDate(date: string): { cityId: string | null; cityName: string } {
    let current = beforeFirstArrival;
    for (const a of arrivals) {
      if (a.date > date) break;
      current = a;
    }
    return current ? { cityId: current.cityId, cityName: current.cityName } : { cityId: null, cityName: UNDEFINED_CITY };
  }

  const days: CheckpointDay[] = [];
  for (let date = trip.startDate; date <= trip.endDate; date = addDays(date, 1)) {
    const { cityId, cityName } = cityForDate(date);

    const transports: CheckpointTransportEvent[] = [];
    for (const r of scheduled) {
      if (r.leg.destinationAt && r.leg.destinationAt.slice(0, 10) === date) {
        transports.push({ kind: "arrival", title: r.bookingTitle, at: r.leg.destinationAt, cityName: r.destinationCityName ?? UNDEFINED_CITY });
      }
      if (r.leg.originAt && r.leg.originAt.slice(0, 10) === date) {
        transports.push({ kind: "departure", title: r.bookingTitle, at: r.leg.originAt, cityName: r.originCityName ?? UNDEFINED_CITY });
      }
    }
    transports.sort((a, b) => a.at.localeCompare(b.at));

    const lodgings: CheckpointLodgingStay[] = lodgingRows
      .filter((l) => l.checkInDate && l.checkOutDate && l.checkInDate <= date && date <= l.checkOutDate)
      .map((l) => ({
        id: l.id,
        name: l.name,
        checkInAt: combine(l.checkInDate, l.checkInTime),
        checkOutAt: combine(l.checkOutDate, l.checkOutTime),
        isCheckInDay: l.checkInDate === date,
        isCheckOutDay: l.checkOutDate === date,
        cityMismatch: !!l.cityId && !!cityId && l.cityId !== cityId,
      }));

    days.push({ date, cityId, cityName, lodgings, transports });
  }

  return { days, unscheduledLegsCount };
}
