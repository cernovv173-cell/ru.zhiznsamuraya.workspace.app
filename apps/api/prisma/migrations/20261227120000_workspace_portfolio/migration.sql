CREATE TABLE "workspace_portfolio_items" (
  "id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "badge" VARCHAR(80) NOT NULL DEFAULT 'Проект',
  "description" VARCHAR(2000) NOT NULL,
  "highlights" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "image_storage_object_id" UUID,
  "image_name" VARCHAR(255),
  "image_content_type" VARCHAR(80),
  "image_size_bytes" BIGINT,
  "image_path" VARCHAR(500),
  "active" BOOLEAN NOT NULL DEFAULT TRUE,
  "position" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_portfolio_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_portfolio_items_image_metadata_check" CHECK (
    (
      "image_storage_object_id" IS NULL
      AND "image_name" IS NULL
      AND "image_content_type" IS NULL
      AND "image_size_bytes" IS NULL
    )
    OR
    (
      "image_storage_object_id" IS NOT NULL
      AND "image_name" IS NOT NULL
      AND "image_content_type" IN ('image/png', 'image/jpeg', 'image/webp')
      AND "image_size_bytes" BETWEEN 1 AND 8388608
    )
  ),
  CONSTRAINT "workspace_portfolio_items_image_source_check" CHECK (
    "image_path" IS NULL
    OR (
      "image_storage_object_id" IS NULL
      AND "image_path" = '/media/portfolio-zhizn-samuraya.jpg'
    )
  ),
  CONSTRAINT "workspace_portfolio_items_position_nonnegative" CHECK ("position" >= 0)
);
CREATE UNIQUE INDEX "workspace_portfolio_items_image_storage_object_id_key"
  ON "workspace_portfolio_items"("image_storage_object_id");
CREATE INDEX "workspace_portfolio_items_active_position_created_at_idx"
  ON "workspace_portfolio_items"("active", "position", "created_at");

INSERT INTO "workspace_portfolio_items"
  ("id", "title", "badge", "description", "highlights", "image_path", "position")
VALUES
  (
    '00000000-0000-4000-8000-000000000301',
    'Сайт «Жизнь самурая»',
    'Собственный демонстрационный проект',
    'Это мой сайт для презентации услуг, а не заказ клиента. На нём собраны форматы сайтов, ориентиры по цене и срокам, этапы работы, ответы на вопросы и форма обращения.',
    ARRAY[
      'Структура и тексты помогают быстро понять предложение',
      'Страница адаптирована для телефона и компьютера',
      'Заявка ведёт прямо к обсуждению задачи'
    ]::TEXT[],
    '/media/portfolio-zhizn-samuraya.jpg',
    0
  );
