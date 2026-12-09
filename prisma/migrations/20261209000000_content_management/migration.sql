BEGIN;

ALTER TABLE "Section"
    ADD COLUMN "slugLocked" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Publication"
    ADD COLUMN "slugLocked" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;

-- Existing sections have no visibility history. Keep their addresses reserved.
UPDATE "Section" SET "slugLocked" = true;
UPDATE "Publication" SET "slugLocked" = true
    WHERE "status" = 'PUBLISHED' OR "publishedAt" IS NOT NULL;

COMMIT;
