CREATE TYPE "public"."transport_notification_type" AS ENUM('CHECKIN_OPEN', 'H24', 'H12');--> statement-breakpoint
CREATE TABLE "transport_notifications_sent" (
	"id" text PRIMARY KEY NOT NULL,
	"booking_id" text NOT NULL,
	"type" "transport_notification_type" NOT NULL,
	"sent_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "notifications_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "transport_notifications_sent" ADD CONSTRAINT "transport_notifications_sent_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "transport_notifications_sent_booking_type_unique" ON "transport_notifications_sent" USING btree ("booking_id","type");