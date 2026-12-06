-- Ticket unico alfanumerico y protocolo de verificacion de salida (Ley N. 29461)
ALTER TABLE "estadia"
  ADD COLUMN IF NOT EXISTS "codigo_ticket" VARCHAR(16),
  ADD COLUMN IF NOT EXISTS "verificacion_salida" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "dni_retiro" VARCHAR(8);

CREATE UNIQUE INDEX IF NOT EXISTS "estadia_codigo_ticket_key" ON "estadia"("codigo_ticket");
