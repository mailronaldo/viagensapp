ALTER TABLE "booking_baggages" ADD COLUMN "requires_luggage_tag" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "booking_baggages" ADD COLUMN "details" text;--> statement-breakpoint
-- "Etiqueta obrigatória" nasceu no assento por engano — preserva o que já foi
-- marcado, carregando pra bagagem do mesmo viajante/trecho antes de apagar a
-- coluna velha (sem bagagem lançada ainda pra esse viajante/trecho, perde-se
-- a marcação: o dado principal, o assento em si, continua intacto).
UPDATE "booking_baggages" bb
SET "requires_luggage_tag" = true
FROM "booking_seats" bs
WHERE bs."requires_luggage_tag" = true
  AND bb."booking_leg_id" = bs."booking_leg_id"
  AND bb."traveler_id" IS NOT DISTINCT FROM bs."traveler_id";--> statement-breakpoint
ALTER TABLE "booking_seats" DROP COLUMN "requires_luggage_tag";