CREATE TABLE "SignLanguage" (
    "id" UUID NOT NULL,
    "code" VARCHAR(16) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "SignLanguage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SignLanguage_code_key" ON "SignLanguage"("code");
CREATE INDEX "SignLanguage_isActive_idx" ON "SignLanguage"("isActive");
