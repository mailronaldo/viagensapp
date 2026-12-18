import { requireTripAccess } from "@/lib/access";
import { formatDateTime } from "@/lib/format";
import { getCheckpointsReport, type CheckpointStay } from "@/services/checkpoints";
import { Card, EmptyState, Tag } from "@/components/ui";

export const metadata = { title: "Checkpoints" };

function freeWindow(stay: CheckpointStay) {
  const starts = [stay.arrivalAt, ...stay.lodgings.map((l) => l.checkInAt)].filter((v): v is string => !!v);
  const ends = [stay.departureAt, ...stay.lodgings.map((l) => l.checkOutAt)].filter((v): v is string => !!v);
  if (starts.length === 0 || ends.length === 0) return null;
  const start = starts.reduce((a, b) => (a > b ? a : b));
  const end = ends.reduce((a, b) => (a < b ? a : b));
  if (start >= end) return null;
  const hours = (new Date(end.replace(" ", "T")).getTime() - new Date(start.replace(" ", "T")).getTime()) / 3_600_000;
  return { start, end, hours };
}

function Row({ label, title, at, tone }: { label: string; title: string | null; at: string | null; tone: "info" | "ok" | "warn" }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
      <div className="flex items-center gap-2">
        <Tag tone={tone}>{label}</Tag>
        <span className="text-slate-600">{title ?? "—"}</span>
      </div>
      <span className="whitespace-nowrap font-medium tabular-nums">{at ? formatDateTime(at) : "—"}</span>
    </div>
  );
}

export default async function CheckpointsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { trip } = await requireTripAccess(id);
  const report = await getCheckpointsReport(trip.id);

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Checkpoints da viagem</h1>
      <p className="mb-6 text-sm text-slate-500">
        Chegada, check-in, check-out e saída de cada cidade, na ordem dos transportes já cadastrados — pra enxergar o
        tempo livre em cada destino e planejar passeios e refeições.
      </p>

      {report.unscheduledLegsCount > 0 && (
        <p className="mb-4 text-xs text-amber-700">
          {report.unscheduledLegsCount} trecho{report.unscheduledLegsCount > 1 ? "s" : ""} de transporte sem data de
          origem nem destino não {report.unscheduledLegsCount > 1 ? "entraram" : "entrou"} nesta sequência.
        </p>
      )}

      {report.stays.length === 0 ? (
        <EmptyState>Nenhum trecho de transporte cadastrado ainda nesta viagem.</EmptyState>
      ) : (
        <ul className="space-y-4">
          {report.stays.map((stay, i) => {
            const free = freeWindow(stay);
            return (
              <li key={i}>
                <Card>
                  <h2 className="mb-2 text-base font-medium">{stay.cityName}</h2>
                  <div className="divide-y divide-slate-100">
                    <Row label="Chegada" title={stay.arrivalTitle} at={stay.arrivalAt} tone="info" />
                    {stay.lodgings.map((l) => (
                      <Row key={`${l.id}-in`} label="Check-in" title={l.name} at={l.checkInAt} tone="ok" />
                    ))}
                    {stay.lodgings.length === 0 && <Row label="Check-in" title="Sem hospedagem encontrada" at={null} tone="warn" />}
                    {stay.lodgings.map((l) => (
                      <Row key={`${l.id}-out`} label="Check-out" title={l.name} at={l.checkOutAt} tone="ok" />
                    ))}
                    <Row label="Saída" title={stay.departureTitle} at={stay.departureAt} tone="info" />
                  </div>
                  {free && (
                    <p className="mt-3 rounded-md bg-brand-50 px-3 py-2 text-xs text-brand-800">
                      Livre pra passeios: {formatDateTime(free.start)} até {formatDateTime(free.end)}
                      {" · "}
                      {free.hours >= 24 ? `${Math.floor(free.hours / 24)}d ${Math.round(free.hours % 24)}h` : `${Math.round(free.hours)}h`}
                    </p>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {report.orphanLodgings.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-2 text-sm font-medium text-slate-600">Hospedagens sem transporte correspondente</h2>
          <ul className="space-y-2">
            {report.orphanLodgings.map((l) => (
              <li key={l.id}>
                <Card className="!p-3 text-sm">
                  <p className="font-medium">
                    {l.name} <span className="font-normal text-slate-500">— {l.cityName}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Check-in: {l.checkInAt ? formatDateTime(l.checkInAt) : "—"} · Check-out:{" "}
                    {l.checkOutAt ? formatDateTime(l.checkOutAt) : "—"}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
