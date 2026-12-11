-- CreateTable
CREATE TABLE "sent_email" (
    "idempotency_key" TEXT NOT NULL,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sent_email_pkey" PRIMARY KEY ("idempotency_key")
);

-- CreateIndex
CREATE INDEX "sent_email_sent_at_idx" ON "sent_email"("sent_at");
