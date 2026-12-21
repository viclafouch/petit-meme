-- CreateTable
CREATE TABLE "export_rate" (
    "key" TEXT NOT NULL,
    "windows_started_at" TIMESTAMP(3)[],
    "windows_left" INTEGER[],
    "day_started_at" TIMESTAMP(3) NOT NULL,
    "day_count" INTEGER NOT NULL,
    "strikes" INTEGER NOT NULL,
    "last_strike_at" TIMESTAMP(3),
    "blocked_until" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "export_rate_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "export_rate_updated_at_idx" ON "export_rate"("updated_at");
