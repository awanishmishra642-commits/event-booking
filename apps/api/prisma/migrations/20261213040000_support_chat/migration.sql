-- Support becomes a conversation: messages in their own table, a CLOSED status for
-- requests the customer confirmed, the account email a bulk booking is for, and the
-- booking support made. Existing single replies are kept as the first staff message.

-- AlterEnum
ALTER TYPE "SupportRequestStatus" ADD VALUE 'CLOSED';

-- CreateTable
CREATE TABLE "support_messages" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "from_staff" BOOLEAN NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);

-- Keep old replies: each becomes a staff message from whoever handled the request.
INSERT INTO "support_messages" ("id", "request_id", "author_id", "from_staff", "body", "created_at")
SELECT gen_random_uuid(), "id", "handled_by_id", true, "response", "updated_at"
FROM "support_requests"
WHERE "response" IS NOT NULL AND "handled_by_id" IS NOT NULL;

-- AlterTable
ALTER TABLE "support_requests" DROP COLUMN "response",
ADD COLUMN     "booking_id" UUID,
ADD COLUMN     "contact_email" TEXT;

-- CreateIndex
CREATE INDEX "support_messages_request_id_created_at_idx" ON "support_messages"("request_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "support_requests_booking_id_key" ON "support_requests"("booking_id");

-- AddForeignKey
ALTER TABLE "support_requests" ADD CONSTRAINT "support_requests_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "support_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
