CREATE TABLE "Note" (
  "id" UUID NOT NULL,
  "ownerId" UUID NOT NULL,
  "text" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "requestId" UUID NOT NULL,
  CONSTRAINT "Note_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Note_text_length" CHECK (char_length("text") BETWEEN 1 AND 10000),
  CONSTRAINT "Note_revision_positive" CHECK ("revision" > 0)
);
CREATE UNIQUE INDEX "Note_ownerId_requestId_key" ON "Note"("ownerId", "requestId");
CREATE INDEX "Note_ownerId_createdAt_id_idx" ON "Note"("ownerId", "createdAt" DESC, "id" DESC);
GRANT SELECT, INSERT ON TABLE "Note" TO arefevpro_app;
GRANT SELECT ON TABLE "_prisma_migrations" TO arefevpro_app;
