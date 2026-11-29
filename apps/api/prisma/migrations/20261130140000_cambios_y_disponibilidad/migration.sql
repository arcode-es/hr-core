-- Cambio de turnos entre compañeros (con aprobación) y disponibilidad de cada persona.
-- CreateEnum
CREATE TYPE "shift_swap_status" AS ENUM ('PENDING_PEER', 'PENDING_APPROVAL', 'APPROVED', 'DECLINED', 'REJECTED', 'CANCELLED', 'VOIDED');

-- AlterEnum


ALTER TYPE "notification_type" ADD VALUE 'SHIFT_SWAP_REQUESTED';
ALTER TYPE "notification_type" ADD VALUE 'SHIFT_SWAP_PENDING';
ALTER TYPE "notification_type" ADD VALUE 'SHIFT_SWAP_RESULT';

-- CreateTable
CREATE TABLE "shift_swaps" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "peer_id" UUID NOT NULL,
    "shift_id" UUID NOT NULL,
    "peer_shift_id" UUID,
    "status" "shift_swap_status" NOT NULL DEFAULT 'PENDING_PEER',
    "note" TEXT,
    "shift_start" TIMESTAMPTZ(3) NOT NULL,
    "shift_end" TIMESTAMPTZ(3) NOT NULL,
    "peer_shift_start" TIMESTAMPTZ(3),
    "peer_shift_end" TIMESTAMPTZ(3),
    "reviewer_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "shift_swaps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unavailability" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "start_time" TEXT,
    "end_time" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unavailability_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shift_swaps_organization_id_status_idx" ON "shift_swaps"("organization_id", "status");

-- CreateIndex
CREATE INDEX "shift_swaps_requester_id_idx" ON "shift_swaps"("requester_id");

-- CreateIndex
CREATE INDEX "shift_swaps_peer_id_idx" ON "shift_swaps"("peer_id");

-- CreateIndex
CREATE INDEX "unavailability_organization_id_date_idx" ON "unavailability"("organization_id", "date");

-- CreateIndex
CREATE INDEX "unavailability_user_id_date_idx" ON "unavailability"("user_id", "date");

-- AddForeignKey
ALTER TABLE "shift_swaps" ADD CONSTRAINT "shift_swaps_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_swaps" ADD CONSTRAINT "shift_swaps_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_swaps" ADD CONSTRAINT "shift_swaps_peer_id_fkey" FOREIGN KEY ("peer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_swaps" ADD CONSTRAINT "shift_swaps_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_swaps" ADD CONSTRAINT "shift_swaps_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_swaps" ADD CONSTRAINT "shift_swaps_peer_shift_id_fkey" FOREIGN KEY ("peer_shift_id") REFERENCES "shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unavailability" ADD CONSTRAINT "unavailability_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unavailability" ADD CONSTRAINT "unavailability_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

