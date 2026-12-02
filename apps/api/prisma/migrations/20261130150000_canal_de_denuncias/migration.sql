-- Canal de denuncias (Ley 2/2023): comunicaciones cifradas, mensajes, libro-registro y responsables del canal.
-- CreateEnum
CREATE TYPE "whistleblowing_status" AS ENUM ('RECEIVED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'CLOSED');

-- CreateEnum
CREATE TYPE "whistleblowing_outcome" AS ENUM ('FOUNDED', 'UNFOUNDED', 'DISMISSED', 'FORWARDED');

-- CreateEnum
CREATE TYPE "whistleblowing_author" AS ENUM ('INFORMANT', 'MANAGER');

-- AlterEnum


ALTER TYPE "notification_type" ADD VALUE 'WHISTLEBLOWING_RECEIVED';
ALTER TYPE "notification_type" ADD VALUE 'WHISTLEBLOWING_MESSAGE';
ALTER TYPE "notification_type" ADD VALUE 'WHISTLEBLOWING_DEADLINE';

-- AlterTable
ALTER TABLE "memberships" ADD COLUMN     "whistleblowing_manager" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "whistleblowing_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "anonymous" BOOLEAN NOT NULL,
    "sealed" TEXT,
    "status" "whistleblowing_status" NOT NULL DEFAULT 'RECEIVED',
    "outcome" "whistleblowing_outcome",
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledge_by" TIMESTAMPTZ(3) NOT NULL,
    "acknowledged_at" TIMESTAMPTZ(3),
    "respond_by" TIMESTAMPTZ(3) NOT NULL,
    "extended_at" TIMESTAMPTZ(3),
    "investigation_started_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "purged_at" TIMESTAMPTZ(3),
    "ack_reminded" BOOLEAN NOT NULL DEFAULT false,
    "response_reminded" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "whistleblowing_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whistleblowing_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "report_id" UUID NOT NULL,
    "author" "whistleblowing_author" NOT NULL,
    "sealed" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whistleblowing_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whistleblowing_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "report_id" UUID,
    "kind" TEXT NOT NULL,
    "actor_id" UUID,
    "actor_name" TEXT,
    "detail" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whistleblowing_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "whistleblowing_reports_code_hash_key" ON "whistleblowing_reports"("code_hash");

-- CreateIndex
CREATE INDEX "whistleblowing_reports_organization_id_status_idx" ON "whistleblowing_reports"("organization_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "whistleblowing_reports_organization_id_reference_key" ON "whistleblowing_reports"("organization_id", "reference");

-- CreateIndex
CREATE INDEX "whistleblowing_messages_report_id_created_at_idx" ON "whistleblowing_messages"("report_id", "created_at");

-- CreateIndex
CREATE INDEX "whistleblowing_events_organization_id_created_at_idx" ON "whistleblowing_events"("organization_id", "created_at");

-- AddForeignKey
ALTER TABLE "whistleblowing_reports" ADD CONSTRAINT "whistleblowing_reports_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whistleblowing_messages" ADD CONSTRAINT "whistleblowing_messages_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "whistleblowing_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whistleblowing_events" ADD CONSTRAINT "whistleblowing_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whistleblowing_events" ADD CONSTRAINT "whistleblowing_events_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "whistleblowing_reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

