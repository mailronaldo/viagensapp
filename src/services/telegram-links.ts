import "server-only";
import { desc, eq } from "drizzle-orm";
import { db, t } from "@/db";

/**
 * Todas as viagens vinculadas a este chat (passadas, em curso e futuras), da
 * mais recente pra mais antiga. `travelerId` nulo = vínculo "Minha conta" do
 * próprio dono/agente: ele gerencia (é membro, mesmo critério da tela
 * "Minhas viagens") todas as viagens, não só as que também viaja.
 * Compartilhado entre o webhook (comando /trocar) e a tool do agente (troca
 * por nome, em linguagem natural).
 */
export async function listLinkedTrips(link: { clientId: string; travelerId: string | null }) {
  const cols = { id: t.trips.id, title: t.trips.title, destination: t.trips.destination, startDate: t.trips.startDate, endDate: t.trips.endDate };

  if (link.travelerId) {
    return db
      .select(cols)
      .from(t.tripTravelers)
      .innerJoin(t.trips, eq(t.trips.id, t.tripTravelers.tripId))
      .where(eq(t.tripTravelers.travelerId, link.travelerId))
      .orderBy(desc(t.trips.startDate));
  }
  return db
    .select(cols)
    .from(t.tripMembers)
    .innerJoin(t.trips, eq(t.trips.id, t.tripMembers.tripId))
    .where(eq(t.tripMembers.userId, link.clientId))
    .orderBy(desc(t.trips.startDate));
}

/** "concluída" / "em andamento" / "em X dias" (ou "amanhã"), a partir de hoje (UTC). */
export function tripStatusLabel(trip: { startDate: string; endDate: string }): string {
  const today = new Date().toISOString().slice(0, 10);
  if (trip.endDate < today) return "concluída";
  if (trip.startDate <= today) return "em andamento";
  const days = Math.round((Date.parse(trip.startDate) - Date.parse(today)) / 86_400_000);
  return days === 1 ? "amanhã" : `em ${days} dias`;
}
