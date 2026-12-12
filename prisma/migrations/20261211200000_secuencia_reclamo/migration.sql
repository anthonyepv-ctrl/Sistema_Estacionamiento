-- Secuencia correlativa del Libro de Reclamaciones.
-- Garantiza que un código eliminado o anulado nunca se vuelva a utilizar.
CREATE TABLE "secuencia_reclamo" (
    "anio" INTEGER NOT NULL,
    "ultimo" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "secuencia_reclamo_pkey" PRIMARY KEY ("anio")
);

-- Inicializa el contador con el correlativo más alto ya registrado por año.
INSERT INTO "secuencia_reclamo" ("anio", "ultimo")
SELECT
    CAST(SPLIT_PART("codigo", '-', 2) AS INTEGER) AS anio,
    MAX(CAST(SPLIT_PART("codigo", '-', 3) AS INTEGER)) AS ultimo
FROM "reclamo"
WHERE "codigo" ~ '^LR-[0-9]{4}-[0-9]+$'
GROUP BY CAST(SPLIT_PART("codigo", '-', 2) AS INTEGER)
ON CONFLICT ("anio") DO NOTHING;
