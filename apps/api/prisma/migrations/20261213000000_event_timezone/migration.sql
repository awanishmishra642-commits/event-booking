-- Each event records its venue's IANA time zone. Existing events are in India.
ALTER TABLE "events" ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata';
