-- Formación y certificados de cada persona, con caducidad y avisos.
ALTER TYPE "notification_type" ADD VALUE 'CREDENTIAL_EXPIRING';

CREATE TYPE "credential_kind" AS ENUM ('MEDICAL_CHECK', 'SAFETY_TRAINING', 'MACHINERY_LICENSE', 'DRIVING_LICENSE', 'OTHER');

CREATE TABLE "credentials" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "kind" "credential_kind" NOT NULL,
  "name" TEXT NOT NULL,
  "issued_on" DATE,
  "expires_on" DATE,
  "notes" TEXT,
  "file_key" TEXT,
  "file_name" TEXT,
  "mime_type" TEXT,
  "replaced_by_id" UUID,
  "notice_stage" INTEGER NOT NULL DEFAULT 0,
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "credentials_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "credentials_replaced_by_id_key" ON "credentials"("replaced_by_id");
CREATE INDEX "credentials_organization_id_expires_on_idx" ON "credentials"("organization_id", "expires_on");
CREATE INDEX "credentials_user_id_idx" ON "credentials"("user_id");

ALTER TABLE "credentials" ADD CONSTRAINT "credentials_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "credentials" ADD CONSTRAINT "credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "credentials" ADD CONSTRAINT "credentials_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "credentials" ADD CONSTRAINT "credentials_replaced_by_id_fkey" FOREIGN KEY ("replaced_by_id") REFERENCES "credentials"("id") ON DELETE SET NULL ON UPDATE CASCADE;
