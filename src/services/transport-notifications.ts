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
  bookingId: string;
  tripId: string;
  tripTitle: string;
  ownerId: string;
  bookingTitle: string;
  type: keyof typeof REMINDER_LABEL;
  triggerAt: string;
  now: string;
  legOrigin: string | null;
  legDestination: string | null;
  legOriginAt: string | null;
};

/** Transportes com notificação ligada cujo aviso (check-in/24h/12h) já venceu e ainda não foi enviado. */
export async function computeDueReminders(): Promise<DueReminder[]> {
  const rows = await db
    .select({
      bookingId: t.bookings.id,
      bookingTitle: t.bookings.title,
      checkInAt: t.bookings.checkInAt,
      tripId: t.trips.id,
      tripTitle: t.trips.title,
      ownerId: t.trips.ownerId,
      timezone: t.trips.timezone,
    })
    .from(t.bookings)
    .innerJoin(t.trips, eq(t.trips.id, t.bookings.tripId))
    .where(eq(t.bookings.notificationsEnabled, true));
  if (rows.length === 0) return [];

  const bookingIds = rows.map((r) => r.bookingId);
  const [firstLegs, sentRows] = await Promise.all([
    db
      .select({ bookingId: t.bookingLegs.bookingId, originAt: t.bookingLegs.originAt, originLocation: t.bookingLegs.originLocation, destinationLocation: t.bookingLegs.destinationLocation })
      .from(t.bookingLegs)
      .where(and(inArray(t.bookingLegs.bookingId, bookingIds), eq(t.bookingLegs.legOrder, 1))),
    db.select().from(t.transportNotificationsSent).where(inArray(t.transportNotificationsSent.bookingId, bookingIds)),
  ]);
  const firstLegByBooking = new Map(firstLegs.map((l) => [l.bookingId, l]));
  const sentSet = new Set(sentRows.map((s) => `${s.bookingId}:${s.type}`));

  const due: DueReminder[] = [];
  for (const r of rows) {
    const now = nowWallClockIn(r.timezone);
    const leg = firstLegByBooking.get(r.bookingId);
    const candidates: { type: DueReminder["type"]; triggerAt: string | null }[] = [
      { type: "CHECKIN_OPEN", triggerAt: r.checkInAt },
      { type: "H24", triggerAt: leg?.originAt ? subtractHours(leg.originAt, 24) : null },
      { type: "H12", triggerAt: leg?.originAt ? subtractHours(leg.originAt, 12) : null },
    ];
    for (const c of candidates) {
      if (!c.triggerAt || c.triggerAt > now) continue;
      if (sentSet.has(`${r.bookingId}:${c.type}`)) continue;
      due.push({
        bookingId: r.bookingId,
        tripId: r.tripId,
        tripTitle: r.tripTitle,
        ownerId: r.ownerId,
        bookingTitle: r.bookingTitle,
        type: c.type,
        triggerAt: c.triggerAt,
        now,
        legOrigin: leg?.originLocation ?? null,
        legDestination: leg?.destinationLocation ?? null,
        legOriginAt: leg?.originAt ?? null,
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
    `✈ ${item.tripTitle} — ${item.bookingTitle}`,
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
    if (r.status === "rejected") console.error("[transport-notifications] falha ao notificar", item.bookingId, item.type, r.reason);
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
    await db.insert(t.transportNotificationsSent).values({ bookingId: item.bookingId, type: item.type }).onConflictDoNothing();
  }
}
