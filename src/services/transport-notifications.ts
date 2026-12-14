import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, t } from "@/db";
import { formatDateTime, nowWallClockIn } from "@/lib/format";
import { sendEmail } from "@/lib/email";
import { sendMessage } from "@/lib/telegram";

// Até quanto tempo depois do horário do aviso ainda vale a pena mandar (ex.:
// notificação ligada depois do prazo, ou servidor fora do ar por um tempo).
// Além disso, só marca como "enviado" sem incomodar com um aviso fora de
// contexto.
const GRACE_HOURS = 6;

const REMINDER_LABEL: Record<"CHECKIN_OPEN" | "H24" | "H12", string> = {
  CHECKIN_OPEN: "o check-in já pode ser feito",
  H24: "faltam 24h para o embarque",
  H12: "faltam 12h para o embarque",
};

/** Subtrai horas de um wall-clock "YYYY-MM-DD HH:MM:SS", devolvendo o mesmo formato. */
function subtractHours(wallClock: string, hours: number): string {
  const ms = parseWallClock(wallClock) - hours * 3_600_000;
  const dt = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())} ${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}:${pad(dt.getUTCSeconds())}`;
}

/** Trata o wall-clock como instante linear só para fazer conta de diferença/offset. */
function parseWallClock(wallClock: string): number {
  const [date, time = "00:00:00"] = wallClock.replace("T", " ").split(" ");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm, ss] = time.split(":").map(Number);
  return Date.UTC(y, m - 1, d, hh, mm, ss || 0);
}

export type DueReminder = {
  legId: string;
  bookingId: string;
  tripId: string;
  tripTitle: string;
  ownerId: string;
  bookingTitle: string;
  /** Só preenchido quando o transporte tem mais de 1 trecho, pra diferenciar ida/volta/trecho N no aviso. */
  legLabel: string | null;
  type: keyof typeof REMINDER_LABEL;
  triggerAt: string;
  now: string;
  legOrigin: string | null;
  legDestination: string | null;
  legOriginAt: string | null;
};

/** Trechos com notificação ligada cujo aviso (check-in/24h/12h) já venceu e ainda não foi enviado. */
export async function computeDueReminders(): Promise<DueReminder[]> {
  const bookingRows = await db
    .select({
      bookingId: t.bookings.id,
      bookingTitle: t.bookings.title,
      tripId: t.trips.id,
      tripTitle: t.trips.title,
      ownerId: t.trips.ownerId,
      timezone: t.trips.timezone,
    })
    .from(t.bookings)
    .innerJoin(t.trips, eq(t.trips.id, t.bookings.tripId))
    .where(eq(t.bookings.notificationsEnabled, true));
  if (bookingRows.length === 0) return [];

  const bookingIds = bookingRows.map((r) => r.bookingId);
  const bookingById = new Map(bookingRows.map((r) => [r.bookingId, r]));
  const legs = await db
    .select({
      legId: t.bookingLegs.id,
      bookingId: t.bookingLegs.bookingId,
      legOrder: t.bookingLegs.legOrder,
      checkInAt: t.bookingLegs.checkInAt,
      originAt: t.bookingLegs.originAt,
      originLocation: t.bookingLegs.originLocation,
      destinationLocation: t.bookingLegs.destinationLocation,
    })
    .from(t.bookingLegs)
    .where(inArray(t.bookingLegs.bookingId, bookingIds));
  if (legs.length === 0) return [];

  const legsPerBooking = new Map<string, number>();
  for (const leg of legs) legsPerBooking.set(leg.bookingId, (legsPerBooking.get(leg.bookingId) ?? 0) + 1);

  const legIds = legs.map((l) => l.legId);
  const sentRows = await db.select().from(t.transportNotificationsSent).where(inArray(t.transportNotificationsSent.legId, legIds));
  const sentSet = new Set(sentRows.map((s) => `${s.legId}:${s.type}`));

  const due: DueReminder[] = [];
  for (const leg of legs) {
    const r = bookingById.get(leg.bookingId);
    if (!r) continue;
    const now = nowWallClockIn(r.timezone);
    const candidates: { type: DueReminder["type"]; triggerAt: string | null }[] = [
      { type: "CHECKIN_OPEN", triggerAt: leg.checkInAt },
      { type: "H24", triggerAt: leg.originAt ? subtractHours(leg.originAt, 24) : null },
      { type: "H12", triggerAt: leg.originAt ? subtractHours(leg.originAt, 12) : null },
    ];
    const multiLeg = (legsPerBooking.get(leg.bookingId) ?? 0) > 1;
    for (const c of candidates) {
      if (!c.triggerAt || c.triggerAt > now) continue;
      if (sentSet.has(`${leg.legId}:${c.type}`)) continue;
      due.push({
        legId: leg.legId,
        bookingId: r.bookingId,
        tripId: r.tripId,
        tripTitle: r.tripTitle,
        ownerId: r.ownerId,
        bookingTitle: r.bookingTitle,
        legLabel: multiLeg ? `Trecho ${leg.legOrder}` : null,
        type: c.type,
        triggerAt: c.triggerAt,
        now,
        legOrigin: leg.originLocation,
        legDestination: leg.destinationLocation,
        legOriginAt: leg.originAt,
      });
    }
  }
  return due;
}

async function notifyOwner(item: DueReminder): Promise<void> {
  const [[link], [owner]] = await Promise.all([
    db
      .select({ chatId: t.telegramLinks.chatId })
      .from(t.telegramLinks)
      .where(and(eq(t.telegramLinks.clientId, item.ownerId), isNull(t.telegramLinks.travelerId)))
      .limit(1),
    db.select({ email: t.users.email }).from(t.users).where(eq(t.users.id, item.ownerId)).limit(1),
  ]);

  const route = [item.legOrigin, item.legDestination].filter(Boolean).join(" → ");
  const lines = [
    `✈ ${item.tripTitle} — ${item.bookingTitle}${item.legLabel ? ` (${item.legLabel})` : ""}`,
    REMINDER_LABEL[item.type],
    route ? route : null,
    item.legOriginAt ? `Embarque: ${formatDateTime(item.legOriginAt)}` : null,
  ].filter(Boolean);
  const text = lines.join("\n");
  const html = `<p>${lines.join("</p><p>")}</p>`;

  const results = await Promise.allSettled([
    link?.chatId ? sendMessage(link.chatId, text) : Promise.resolve(),
    owner?.email ? sendEmail({ to: owner.email, subject: `${item.tripTitle} — ${item.bookingTitle}`, html }) : Promise.resolve(),
  ]);
  for (const r of results) {
    if (r.status === "rejected") console.error("[transport-notifications] falha ao notificar", item.legId, item.type, r.reason);
  }
}

/** Varredura periódica: manda os avisos vencidos (dentro da janela de tolerância) e marca todos como enviados. */
export async function runTransportNotificationsSweep(): Promise<void> {
  const due = await computeDueReminders();
  for (const item of due) {
    const ageHours = (parseWallClock(item.now) - parseWallClock(item.triggerAt)) / 3_600_000;
    if (ageHours <= GRACE_HOURS) {
      await notifyOwner(item);
    }
    await db.insert(t.transportNotificationsSent).values({ legId: item.legId, type: item.type }).onConflictDoNothing();
  }
}
