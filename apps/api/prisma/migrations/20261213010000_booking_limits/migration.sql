-- Who made a booking on a customer's behalf, and a faster per-person count for the
-- 10-tickets-per-event limit (the (event_id, user_id) index also serves event_id lookups).
-- DropIndex
DROP INDEX "bookings_event_id_idx";
-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "booked_by_id" UUID;
-- CreateIndex
CREATE INDEX "bookings_event_id_user_id_idx" ON "bookings"("event_id", "user_id");
-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_booked_by_id_fkey" FOREIGN KEY ("booked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
