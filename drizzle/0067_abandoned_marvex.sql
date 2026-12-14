-- "BOOKING_SEAT" entra no enum via troca de tipo (create/cast/drop/rename), não
-- ALTER TYPE ... ADD VALUE: o migrator roda todo o lote de migrações pendentes
-- numa única transação (ver 0051/0060) e ADD VALUE não pode ser lido na mesma
-- transação em que foi adicionado.
CREATE TYPE "payment_source_type_new" AS ENUM ('EXPENSE', 'ITEM_COST', 'ITEM_RESERVATION', 'ACTIVITY_TICKET', 'PASS', 'TRANSPORT_VOUCHER', 'LODGING_VOUCHER', 'TRAVEL_INSURANCE', 'ITEM_EXPENSE', 'CHIP', 'BOOKING_SEAT');
--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "source_type" TYPE "payment_source_type_new" USING "source_type"::text::"payment_source_type_new";
--> statement-breakpoint
DROP TYPE "payment_source_type";
--> statement-breakpoint
ALTER TYPE "payment_source_type_new" RENAME TO "payment_source_type";
--> statement-breakpoint
ALTER TABLE "transport_notifications_sent" DROP CONSTRAINT "transport_notifications_sent_booking_id_bookings_id_fk";
--> statement-breakpoint
DROP INDEX "transport_notifications_sent_booking_type_unique";--> statement-breakpoint
ALTER TABLE "booking_legs" ADD COLUMN "check_in_at" timestamp;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD COLUMN "price" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "booking_seats" ADD COLUMN "currency" text;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD COLUMN "status" "value_status" DEFAULT 'ESTIMADO' NOT NULL;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "transport_notifications_sent" ADD COLUMN "leg_id" text;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_category_expense_categories_id_fk" FOREIGN KEY ("category") REFERENCES "public"."expense_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_notifications_sent" ADD CONSTRAINT "transport_notifications_sent_leg_id_booking_legs_id_fk" FOREIGN KEY ("leg_id") REFERENCES "public"."booking_legs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Preserva o check-in já cadastrado (ida: trecho 1) antes de o campo sair de `bookings`.
UPDATE "booking_legs" SET "check_in_at" = "bookings"."check_in_at"
  FROM "bookings"
  WHERE "booking_legs"."booking_id" = "bookings"."id"
    AND "booking_legs"."leg_order" = 1
    AND "bookings"."check_in_at" IS NOT NULL;--> statement-breakpoint
-- Controle de idempotência (dado só interno): associa cada aviso já enviado ao trecho 1 —
-- pior caso de um booking com mais de 1 trecho é reenviar o aviso do trecho 2 uma vez.
UPDATE "transport_notifications_sent" SET "leg_id" = "booking_legs"."id"
  FROM "booking_legs"
  WHERE "booking_legs"."booking_id" = "transport_notifications_sent"."booking_id"
    AND "booking_legs"."leg_order" = 1;--> statement-breakpoint
DELETE FROM "transport_notifications_sent" WHERE "leg_id" IS NULL;--> statement-breakpoint
ALTER TABLE "transport_notifications_sent" ALTER COLUMN "leg_id" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "transport_notifications_sent_leg_type_unique" ON "transport_notifications_sent" USING btree ("leg_id","type");--> statement-breakpoint
ALTER TABLE "bookings" DROP COLUMN "check_in_at";--> statement-breakpoint
ALTER TABLE "transport_notifications_sent" DROP COLUMN "booking_id";