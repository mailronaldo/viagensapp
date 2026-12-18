CREATE TABLE "lodging_facilities" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "lodging_facilities_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "lodging_facility_links" (
	"lodging_id" text NOT NULL,
	"facility_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meal_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "meal_plans_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "lodging_vouchers" ADD COLUMN "adult_guests" integer;--> statement-breakpoint
ALTER TABLE "lodging_vouchers" ADD COLUMN "child_guests" integer;--> statement-breakpoint
ALTER TABLE "lodging_vouchers" ADD COLUMN "meal_plan_id" text;--> statement-breakpoint
ALTER TABLE "lodging_vouchers" ADD COLUMN "double_beds" integer;--> statement-breakpoint
ALTER TABLE "lodging_vouchers" ADD COLUMN "single_beds" integer;--> statement-breakpoint
ALTER TABLE "lodging_vouchers" ADD COLUMN "sofa_beds" integer;--> statement-breakpoint
ALTER TABLE "lodging_vouchers" ADD COLUMN "bathrooms" integer;--> statement-breakpoint
ALTER TABLE "lodging_vouchers" ADD COLUMN "has_kitchen" boolean;--> statement-breakpoint
ALTER TABLE "lodgings" ADD COLUMN "host_phone" text;--> statement-breakpoint
ALTER TABLE "lodging_facility_links" ADD CONSTRAINT "lodging_facility_links_lodging_id_lodgings_id_fk" FOREIGN KEY ("lodging_id") REFERENCES "public"."lodgings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lodging_facility_links" ADD CONSTRAINT "lodging_facility_links_facility_id_lodging_facilities_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."lodging_facilities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lodging_facility_links_unique" ON "lodging_facility_links" USING btree ("lodging_id","facility_id");--> statement-breakpoint
ALTER TABLE "lodging_vouchers" ADD CONSTRAINT "lodging_vouchers_meal_plan_id_meal_plans_id_fk" FOREIGN KEY ("meal_plan_id") REFERENCES "public"."meal_plans"("id") ON DELETE set null ON UPDATE no action;