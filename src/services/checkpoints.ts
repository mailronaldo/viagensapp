import "server-only";
import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, t } from "@/db";

const originCity = alias(t.cities, "checkpoints_origin_city");
const destinationCity = alias(t.cities, "checkpoints_destination_city");

const UNDEFINED_CITY = "Cidade não definida";

export type CheckpointLodging = {
  id: string;
  name: string;
  checkInAt: string | null;
  checkOutAt: string | null;
};

/** Uma estadia na cidade: chegada (trecho que levou até lá) → check-in/out da hospedagem → saída (próximo trecho). */
export type CheckpointStay = {
  cityId: string | null;
  cityName: string;
  arrivalAt: string | null;
  arrivalTitle: string | null;
  departureAt: string | null;
  departureTitle: string | null;
  lodgings: CheckpointLodging[];
};

export type CheckpointsReport = {
  stays: CheckpointStay[];
  /** Hospedagens cuja cidade não bate com nenhuma estadia derivada dos transportes (ou sem cidade cadastrada). */
  orphanLodgings: (CheckpointLodging & { cityName: string })[];
  /** Trechos sem nenhuma data (origem e destino em branco) — não entram na sequência por falta de como ordená-los. */
  unscheduledLegsCount: number;
};

function combine(date: string | null, time: string | null): string | null {
  if (!date) return null;
  return `${date} ${time ?? "00:00"}:00`;
}

/** Relatório "Checkpoints": datas/horas de chegada, check-in, check-out e saída de cada cidade visitada. */
export async function getCheckpointsReport(tripId: string): Promise<CheckpointsReport> {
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
  const cityNameById = new Map<string, string>();
  for (const r of legRows) {
    if (r.leg.originCityId && r.originCityName) cityNameById.set(r.leg.originCityId, r.originCityName);
    if (r.leg.destinationCityId && r.destinationCityName) cityNameById.set(r.leg.destinationCityId, r.destinationCityName);
  }

  const matchedLodgingIds = new Set<string>();
  const stays: CheckpointStay[] = scheduled.map((row, i) => {
    const next = scheduled[i + 1];
    const cityId = row.leg.destinationCityId;
    const arrivalAt = row.leg.destinationAt;
    const departureAt = next?.leg.originAt ?? null;
    const lodgings: CheckpointLodging[] = [];
    for (const l of lodgingRows) {
      if (!cityId || l.cityId !== cityId) continue;
      const checkIn = l.checkInDate;
      if (!checkIn) continue;
      const afterArrival = !arrivalAt || checkIn >= arrivalAt.slice(0, 10);
      const beforeDeparture = !departureAt || checkIn <= departureAt.slice(0, 10);
      if (afterArrival && beforeDeparture) {
        matchedLodgingIds.add(l.id);
        lodgings.push({
          id: l.id,
          name: l.name,
          checkInAt: combine(l.checkInDate, l.checkInTime),
          checkOutAt: combine(l.checkOutDate, l.checkOutTime),
        });
      }
    }
    return {
      cityId,
      cityName: (cityId && cityNameById.get(cityId)) || UNDEFINED_CITY,
      arrivalAt,
      arrivalTitle: row.bookingTitle,
      departureAt,
      departureTitle: next?.bookingTitle ?? null,
      lodgings,
    };
  });

  const orphanLodgings = lodgingRows
    .filter((l) => !matchedLodgingIds.has(l.id))
    .map((l) => ({
      id: l.id,
      name: l.name,
      cityName: (l.cityId && cityNameById.get(l.cityId)) || UNDEFINED_CITY,
      checkInAt: combine(l.checkInDate, l.checkInTime),
      checkOutAt: combine(l.checkOutDate, l.checkOutTime),
    }));

  return { stays, orphanLodgings, unscheduledLegsCount };
}
