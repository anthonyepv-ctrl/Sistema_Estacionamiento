-- Revocación persistente de sesiones y detalle estructurado de pagos mixtos
ALTER TABLE "usuario" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "pago" ADD COLUMN "detalle_mixto" VARCHAR(255);

-- Limpieza de métodos mixtos históricos que ya no estén referenciados por ningún pago.
DELETE FROM "metodo_pago"
WHERE "nombre" LIKE '%S/%'
  AND NOT EXISTS (
    SELECT 1
    FROM "pago"
    WHERE "pago"."id_metodo_pago" = "metodo_pago"."id_metodo_pago"
  );
