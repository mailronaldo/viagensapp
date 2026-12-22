import { desc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { requireClient } from "@/lib/auth";
import { formatDateTime, formatWeekday } from "@/lib/format";
import { getCheckpointsReport, type CheckpointDay } from "@/services/checkpoints";
import { Card, EmptyState, Field, Tag, btnOutline, inputCls } from "@/components/ui";

export const metadata = { title: "Checkpoints" };

function TransportRow({ event }: { event: CheckpointDay["transports"][number] }) {
  const label = event.kind === "arrival" ? "Chegada" : "Saída";
  return (
    <div className="flex items-center justify-between gap-3 py-1 text-sm">
      <div className="flex items-center gap-2">
        <Tag tone="info">{label}</Tag>
        <span className="text-slate-600">
          {event.title} — {event.cityName}
        </span>
      </div>
      <span className="whitespace-nowrap font-medium tabular-nums">{formatDateTime(event.at)}</span>
    </div>
  );
}

function LodgingRow({ lodging }: { lodging: CheckpointDay["lodgings"][number] }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 text-sm">
      <div className="flex items-center gap-2">
        <Tag tone="ok">Hospedagem</Tag>
        <span className="text-slate-600">{lodging.name}</span>
        {lodging.isCheckInDay && <Tag tone="neutral">check-in</Tag>}
        {lodging.isCheckOutDay && <Tag tone="neutral">check-out</Tag>}
        {lodging.cityMismatch && <Tag tone="warn">cidade diverge do transporte</Tag>}
      </div>
      {(lodging.isCheckInDay || lodging.isCheckOutDay) && (
        <span className="whitespace-nowrap font-medium tabular-nums">
          {lodging.isCheckInDay ? formatDateTime(lodging.checkInAt) : formatDateTime(lodging.checkOutAt)}
        </span>
      )}
    </div>
  );
}

export default async function CheckpointsToolPage({ searchParams }: { searchParams: Promise<{ tripId?: string }> }) {
  const user = await requireClient();
  const { tripId } = await searchParams;

  const rows = await db
    .select({ trip: t.trips })
    .from(t.tripMembers)
    .innerJoin(t.trips, eq(t.trips.id, t.tripMembers.tripId))
    .where(eq(t.tripMembers.userId, user.id))
    .orderBy(desc(t.trips.startDate));
  const trips = rows.map(({ trip }) => trip);
  const selectedTrip = tripId ? trips.find((tr) => tr.id === tripId) ?? null : null;

  const report = selectedTrip ? await getCheckpointsReport(selectedTrip.id) : null;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-1 text-xl font-semibold">Checkpoints</h1>
      <p className="mb-4 text-sm text-slate-500">
        Dia a dia da viagem: em que cidade e hospedagem estamos, e os transportes do dia — pra enxergar o tempo livre
        em cada destino e planejar passeios e refeições depois que transporte e hospedagem já estão fechados.
      </p>

      <Card className="mb-4">
        <form method="GET" className="flex flex-wrap items-end gap-3">
          <Field label="Viagem" className="min-w-56 flex-1">
            <select name="tripId" defaultValue={tripId ?? ""} className={inputCls}>
              <option value="">Selecione…</option>
              {trips.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.title}
                </option>
              ))}
            </select>
          </Field>
          <button className={btnOutline}>Selecionar</button>
        </form>
      </Card>

      {report && (
        <>
          {report.unscheduledLegsCount > 0 && (
            <p className="mb-4 text-xs text-amber-700">
              {report.unscheduledLegsCount} trecho{report.unscheduledLegsCount > 1 ? "s" : ""} de transporte sem data
              de origem nem destino não {report.unscheduledLegsCount > 1 ? "entraram" : "entrou"} nesta sequência.
            </p>
          )}

          {report.days.length === 0 ? (
            <EmptyState>Nenhum dia encontrado nesta viagem.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {report.days.map((day) => (
                <li key={day.date}>
                  <Card>
                    <div className="mb-2 flex items-baseline justify-between gap-3">
                      <h2 className="text-base font-medium capitalize">{formatWeekday(day.date)}</h2>
                      <span className="text-sm font-medium text-slate-600">{day.cityName}</span>
                    </div>
                    {day.lodgings.length === 0 && day.transports.length === 0 ? (
                      <p className="text-sm text-slate-400">—</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {day.lodgings.map((l) => (
                          <LodgingRow key={l.id} lodging={l} />
                        ))}
                        {day.transports.map((ev, i) => (
                          <TransportRow key={i} event={ev} />
                        ))}
                      </div>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
