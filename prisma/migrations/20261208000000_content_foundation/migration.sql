BEGIN;

-- CreateEnum
CREATE TYPE "SectionVisibility" AS ENUM ('HIDDEN', 'PUBLIC');

-- CreateEnum
CREATE TYPE "SectionIcon" AS ENUM ('mountains', 'robot', 'drone', 'chip', 'folder');

-- CreateEnum
CREATE TYPE "PublicationStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "PublicationVisibility" AS ENUM ('PRIVATE', 'PUBLIC');

-- CreateTable
CREATE TABLE "Section" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(120) NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "icon" "SectionIcon" NOT NULL DEFAULT 'folder',
    "artwork" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "visibility" "SectionVisibility" NOT NULL DEFAULT 'HIDDEN',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Section_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Section_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT "Section_artwork_path" CHECK ("artwork" ~ '^/art/[A-Za-z0-9][A-Za-z0-9._-]*(/[A-Za-z0-9][A-Za-z0-9._-]*)*$')
);

-- CreateTable
CREATE TABLE "Publication" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(120) NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "contentVersion" INTEGER NOT NULL DEFAULT 1,
    "sectionId" UUID NOT NULL,
    "coverSrc" TEXT NOT NULL,
    "coverAlt" TEXT NOT NULL,
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "visibility" "PublicationVisibility" NOT NULL DEFAULT 'PRIVATE',
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Publication_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Publication_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT "Publication_cover_path" CHECK ("coverSrc" ~ '^/art/[A-Za-z0-9][A-Za-z0-9._-]*(/[A-Za-z0-9][A-Za-z0-9._-]*)*$'),
    CONSTRAINT "Publication_publish_date" CHECK ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL),
    CONSTRAINT "Publication_document_shape" CHECK ((
        "contentVersion" > 0
        AND jsonb_typeof("content") = 'object'
        AND "content"->>'type' = 'doc'
        AND jsonb_typeof("content"->'content') = 'array'
    ) IS TRUE)
);

-- CreateIndex
CREATE UNIQUE INDEX "Section_slug_key" ON "Section"("slug");

-- CreateIndex
CREATE INDEX "Section_visibility_sortOrder_slug_idx" ON "Section"("visibility", "sortOrder", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Publication_slug_key" ON "Publication"("slug");

-- CreateIndex
CREATE INDEX "Publication_status_visibility_publishedAt_idx" ON "Publication"("status", "visibility", "publishedAt");

-- CreateIndex
CREATE INDEX "Publication_sectionId_status_visibility_publishedAt_idx" ON "Publication"("sectionId", "status", "visibility", "publishedAt");

-- AddForeignKey
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
