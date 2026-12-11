-- Verificación de espacios accesibles (Ley N.° 29973 / Ley N.° 28084 / CONADIS)
ALTER TABLE "estadia"
  ADD COLUMN "dni_conadis" VARCHAR(8),
  ADD COLUMN "codigo_conadis" VARCHAR(30),
  ADD COLUMN "verificacion_conadis" VARCHAR(20) NOT NULL DEFAULT 'NO_APLICA',
  ADD COLUMN "verificado_por" VARCHAR(50),
  ADD COLUMN "fecha_verificacion" TIMESTAMP(3);

ALTER TABLE "reserva"
  ADD COLUMN "dni_conadis" VARCHAR(8),
  ADD COLUMN "codigo_conadis" VARCHAR(30),
  ADD COLUMN "verificacion_conadis" VARCHAR(20) NOT NULL DEFAULT 'NO_APLICA',
  ADD COLUMN "verificado_por" VARCHAR(50),
  ADD COLUMN "fecha_verificacion" TIMESTAMP(3);

-- Las estadías y reservas accesibles que ya estaban activas quedan pendientes de verificación física.
UPDATE "estadia"
SET "verificacion_conadis" = 'PENDIENTE'
WHERE "es_preferencial" = true AND "hora_salida" IS NULL;

UPDATE "reserva"
SET "verificacion_conadis" = 'PENDIENTE'
WHERE "es_preferencial" = true AND "estado" = 'VIGENTE';
