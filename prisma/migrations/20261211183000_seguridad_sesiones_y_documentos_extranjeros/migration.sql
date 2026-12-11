ALTER TABLE "usuario" ALTER COLUMN "dni" TYPE VARCHAR(15);

ALTER TABLE "usuario" ADD COLUMN IF NOT EXISTS "token_revocado_antes_de" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "token_revocado" (
  "jti" VARCHAR(64) NOT NULL,
  "expira_en" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "token_revocado_pkey" PRIMARY KEY ("jti")
);

CREATE INDEX IF NOT EXISTS "token_revocado_expira_en_idx" ON "token_revocado"("expira_en");
