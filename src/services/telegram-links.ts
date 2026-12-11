import "server-only";
import { and, eq, gte } from "drizzle-orm";
import { db, t } from "@/db";

/**
 * Viagens em curso/futuras vinculadas a este chat, na ordem em que começam.
 * `travelerId` nulo = vínculo "Minha conta" do próprio dono/agente: ele gerencia
 * (é membro, mesmo critério da tela "Minhas viagens") todas as viagens, não só
 * as que também viaja. Compartilhado entre o webhook (comando /trocar) e a
 * tool do agente (troca por nome, em linguagem natural).
 */
export async function listLinkedTrips(link: { clientId: string; travelerId: string | null }) {
  const today = new Date().toISOString().slice(0, 10);
  const cols = { id: t.trips.id, title: t.trips.title, destination: t.trips.destination, startDate: t.trips.startDate, endDate: t.trips.endDate };

  if (link.travelerId) {
    return db
      .select(cols)
      .from(t.tripTravelers)
      .innerJoin(t.trips, eq(t.trips.id, t.tripTravelers.tripId))
      .where(and(eq(t.tripTravelers.travelerId, link.travelerId), gte(t.trips.endDate, today)))
      .orderBy(t.trips.startDate);
  }
  return db
    .select(cols)
    .from(t.tripMembers)
    .innerJoin(t.trips, eq(t.trips.id, t.tripMembers.tripId))
    .where(and(eq(t.tripMembers.userId, link.clientId), gte(t.trips.endDate, today)))
    .orderBy(t.trips.startDate);
}
