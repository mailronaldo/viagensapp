ALTER TABLE "booking_seats" ADD COLUMN "requires_luggage_tag" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD COLUMN "details" text;