ALTER TABLE "lodging_vouchers" ADD COLUMN "receipt_document_id" text;--> statement-breakpoint
ALTER TABLE "lodgings" ADD COLUMN "website_url" text;--> statement-breakpoint
ALTER TABLE "lodgings" ADD COLUMN "management_url" text;--> statement-breakpoint
ALTER TABLE "lodgings" ADD COLUMN "attachment_document_id" text;--> statement-breakpoint
ALTER TABLE "lodging_vouchers" ADD CONSTRAINT "lodging_vouchers_receipt_document_id_documents_id_fk" FOREIGN KEY ("receipt_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lodgings" ADD CONSTRAINT "lodgings_attachment_document_id_documents_id_fk" FOREIGN KEY ("attachment_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;