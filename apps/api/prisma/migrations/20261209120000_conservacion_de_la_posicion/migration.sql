-- Plazo de conservación de la posición de los fichajes: cuándo se borraron coordenadas y dirección.
-- AlterTable
ALTER TABLE "time_entries" ADD COLUMN     "position_purged_at" TIMESTAMPTZ(3);
