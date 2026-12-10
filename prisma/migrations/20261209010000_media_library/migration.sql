BEGIN;
CREATE TYPE "MediaState" AS ENUM ('READY', 'ARCHIVED');

CREATE TABLE "MediaAsset" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "storageKey" uuid NOT NULL UNIQUE,
  "originalName" text NOT NULL,
  "mimeType" text NOT NULL,
  "size" integer NOT NULL CHECK ("size" > 0),
  "thumbnailSize" integer NOT NULL CHECK ("thumbnailSize" > 0),
  "width" integer NOT NULL CHECK ("width" > 0),
  "height" integer NOT NULL CHECK ("height" > 0),
  "checksum" text NOT NULL,
  "title" text NOT NULL,
  "alt" text NOT NULL,
  "uploadedAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "uploaderId" uuid NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "state" "MediaState" NOT NULL DEFAULT 'READY'
);

ALTER TABLE "Section" ADD COLUMN "artworkAlt" text NOT NULL DEFAULT '',
  ADD COLUMN "mediaId" uuid REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Publication" ADD COLUMN "mediaId" uuid REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PublicationMedia" (
  "publicationId" uuid NOT NULL REFERENCES "Publication"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "mediaId" uuid NOT NULL REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  PRIMARY KEY ("publicationId", "mediaId")
);

CREATE INDEX "Section_mediaId_idx" ON "Section" ("mediaId");
CREATE INDEX "Publication_mediaId_idx" ON "Publication" ("mediaId");
CREATE INDEX "PublicationMedia_mediaId_idx" ON "PublicationMedia" ("mediaId");
CREATE INDEX "MediaAsset_state_uploadedAt_id_idx" ON "MediaAsset" ("state", "uploadedAt", "id");
COMMIT;
