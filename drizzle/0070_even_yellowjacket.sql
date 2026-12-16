CREATE TYPE "public"."pass_usage_mode" AS ENUM('VALIDITY_DAYS', 'USAGE_LIMIT');--> statement-breakpoint
CREATE TABLE "pass_types" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "pass_types_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "transport_pass_usages" (
	"id" text PRIMARY KEY NOT NULL,
	"booking_id" text NOT NULL,
	"pass_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Seed inicial: só "Atração" e "Transporte" existiam até aqui (implícito — todo
-- passe cadastrado até hoje era de atividade).
INSERT INTO "pass_types" ("id", "name") VALUES
	('ATTRACTION', 'Atração'),
	('TRANSPORT', 'Transporte');--> statement-breakpoint
ALTER TABLE "passes" ADD COLUMN "pass_type_id" text;--> statement-breakpoint
ALTER TABLE "passes" ADD COLUMN "usage_mode" "pass_usage_mode";--> statement-breakpoint
-- Passes já cadastrados eram todos de atividade, e o controle original do
-- sistema era por validade em dias — backfill conservador pros dados reais.
UPDATE "passes" SET "pass_type_id" = 'ATTRACTION' WHERE "pass_type_id" IS NULL;--> statement-breakpoint
UPDATE "passes" SET "usage_mode" = 'VALIDITY_DAYS' WHERE "usage_mode" IS NULL;--> statement-breakpoint
ALTER TABLE "passes" ALTER COLUMN "pass_type_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "passes" ALTER COLUMN "usage_mode" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "transport_pass_usages" ADD CONSTRAINT "transport_pass_usages_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_pass_usages" ADD CONSTRAINT "transport_pass_usages_pass_id_passes_id_fk" FOREIGN KEY ("pass_id") REFERENCES "public"."passes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "transport_pass_usages_unique" ON "transport_pass_usages" USING btree ("booking_id","pass_id");--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_pass_type_id_pass_types_id_fk" FOREIGN KEY ("pass_type_id") REFERENCES "public"."pass_types"("id") ON DELETE no action ON UPDATE no action;
