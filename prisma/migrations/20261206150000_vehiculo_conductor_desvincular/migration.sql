ALTER TABLE "vehiculo_conductor" ADD COLUMN "activo" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "vehiculo_conductor" ADD COLUMN "desvinculado_en" TIMESTAMP(3);
CREATE INDEX "vehiculo_conductor_placa_activo_idx" ON "vehiculo_conductor"("placa", "activo");
