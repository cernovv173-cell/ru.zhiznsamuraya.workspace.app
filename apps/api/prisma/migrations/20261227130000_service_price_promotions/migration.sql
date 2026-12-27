ALTER TABLE "workspace_service_price_items"
  ADD COLUMN "promotion_price_kopecks" BIGINT,
  ADD COLUMN "promotion_ends_on" DATE;

ALTER TABLE "workspace_service_price_items"
  ADD CONSTRAINT "workspace_service_price_promotion_positive"
    CHECK ("promotion_price_kopecks" IS NULL OR "promotion_price_kopecks" > 0),
  ADD CONSTRAINT "workspace_service_price_promotion_fields_paired"
    CHECK (("promotion_price_kopecks" IS NULL) = ("promotion_ends_on" IS NULL)),
  ADD CONSTRAINT "workspace_service_price_promotion_below_regular"
    CHECK ("promotion_price_kopecks" IS NULL OR "promotion_price_kopecks" < "price_kopecks");
