-- Congelar tarifa contratada al momento de crear una reserva web (Art. 19 INDECOPI)
ALTER TABLE "reserva"
  ADD COLUMN IF NOT EXISTS "id_tarifa" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reserva_id_tarifa_fkey'
  ) THEN
    ALTER TABLE "reserva"
      ADD CONSTRAINT "reserva_id_tarifa_fkey"
      FOREIGN KEY ("id_tarifa") REFERENCES "tarifa"("id_tarifa")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
