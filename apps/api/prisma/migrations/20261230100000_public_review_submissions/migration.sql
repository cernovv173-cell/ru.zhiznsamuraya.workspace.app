CREATE TYPE "public_review_status" AS ENUM ('PENDING', 'PUBLISHED', 'REJECTED');

CREATE TABLE "public_review_submissions" (
    "id" UUID NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "review_text" VARCHAR(2000) NOT NULL,
    "publication_consent" BOOLEAN NOT NULL DEFAULT false,
    "publication_consent_at" TIMESTAMPTZ(3),
    "status" "public_review_status" NOT NULL DEFAULT 'PENDING',
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "public_review_submissions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "public_review_submissions_status_created_at_idx"
    ON "public_review_submissions"("status", "created_at");
