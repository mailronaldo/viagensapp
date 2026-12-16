ALTER TABLE "passes" ADD COLUMN "management_url" text;--> statement-breakpoint
ALTER TABLE "passes" ADD COLUMN "attachment_document_id" text;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_attachment_document_id_documents_id_fk" FOREIGN KEY ("attachment_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;