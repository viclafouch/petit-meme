-- CreateTable
CREATE TABLE "export_budget" (
    "key" TEXT NOT NULL,
    "window_started_at" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,
    "burst_started_at" TIMESTAMP(3) NOT NULL,
    "burst_count" INTEGER NOT NULL,
    "strikes" INTEGER NOT NULL,
    "last_strike_at" TIMESTAMP(3),
    "blocked_until" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "export_budget_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "export_budget_updated_at_idx" ON "export_budget"("updated_at");
