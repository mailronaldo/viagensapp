CREATE TYPE "public"."voucher_check_in_status" AS ENUM('AGUARDANDO_ABERTURA', 'LIBERADO', 'CONCLUIDO');--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "management_url" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "check_in_at" timestamp;--> statement-breakpoint
ALTER TABLE "transport_vouchers" ADD COLUMN "ticket_number" text;--> statement-breakpoint
ALTER TABLE "transport_vouchers" ADD COLUMN "order_number" text;--> statement-breakpoint
ALTER TABLE "transport_vouchers" ADD COLUMN "check_in_status" "voucher_check_in_status" DEFAULT 'AGUARDANDO_ABERTURA' NOT NULL;--> statement-breakpoint
ALTER TABLE "transport_vouchers" ADD COLUMN "boarding_pass_document_id" text;--> statement-breakpoint
ALTER TABLE "transport_vouchers" ADD CONSTRAINT "transport_vouchers_boarding_pass_document_id_documents_id_fk" FOREIGN KEY ("boarding_pass_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;