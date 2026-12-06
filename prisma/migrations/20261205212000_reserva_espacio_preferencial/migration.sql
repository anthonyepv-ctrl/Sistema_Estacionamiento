-- Soporte de espacios accesibles (Ley N. 29973 / CONADIS) en reservas web
ALTER TABLE "reserva"
  ADD COLUMN IF NOT EXISTS "es_preferencial" BOOLEAN NOT NULL DEFAULT false;
