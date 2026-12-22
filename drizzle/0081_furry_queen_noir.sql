ALTER TYPE "public"."payment_source_type" ADD VALUE 'TRAVEL_VISA';--> statement-breakpoint
CREATE TABLE "travel_visas" (
	"id" text PRIMARY KEY NOT NULL,
	"trip_id" text NOT NULL,
	"traveler_id" text,
	"name" text NOT NULL,
	"issuer" text,
	"issuer_url" text,
	"attachment_document_id" text,
	"start_date" date,
	"end_date" date,
	"price" numeric(12, 2),
	"currency" text,
	"status" "value_status" DEFAULT 'ESTIMADO' NOT NULL,
	"category" text,
	"details" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "travel_visas" ADD CONSTRAINT "travel_visas_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_visas" ADD CONSTRAINT "travel_visas_traveler_id_travelers_id_fk" FOREIGN KEY ("traveler_id") REFERENCES "public"."travelers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_visas" ADD CONSTRAINT "travel_visas_attachment_document_id_documents_id_fk" FOREIGN KEY ("attachment_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_visas" ADD CONSTRAINT "travel_visas_category_expense_categories_id_fk" FOREIGN KEY ("category") REFERENCES "public"."expense_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
INSERT INTO "expense_categories" ("id", "name") VALUES ('VISTO', 'Visto')
ON CONFLICT ("name") DO NOTHING;