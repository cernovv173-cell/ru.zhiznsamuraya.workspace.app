CREATE TABLE "workspace_service_price_items" (
  "id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "category" VARCHAR(80) NOT NULL DEFAULT 'Сайты на шаблоне',
  "description" VARCHAR(2000) NOT NULL DEFAULT '',
  "price_kopecks" BIGINT NOT NULL,
  "estimated_time" VARCHAR(80) NOT NULL DEFAULT '',
  "active" BOOLEAN NOT NULL DEFAULT TRUE,
  "position" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_service_price_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_service_price_items_price_positive" CHECK ("price_kopecks" > 0)
);
CREATE INDEX "workspace_service_price_items_active_category_position_idx"
  ON "workspace_service_price_items"("active", "category", "position");

INSERT INTO "workspace_service_price_items"
  ("id", "title", "category", "description", "price_kopecks", "estimated_time", "position")
VALUES
  ('00000000-0000-4000-8000-000000000201', 'Лендинг на шаблоне · до 6–8 блоков', 'Сайты на шаблоне', 'Настройка готового шаблона, адаптация цветов, размещение переданных материалов, форма заявки и проверка мобильной версии.', 1500000, '3–5 рабочих дней', 0),
  ('00000000-0000-4000-8000-000000000202', 'Сайт компании на шаблоне · до 5 страниц', 'Сайты на шаблоне', 'Адаптация шаблона, сборка до пяти страниц, навигация, форма обратной связи и базовая проверка сайта.', 3000000, '7–10 рабочих дней', 1),
  ('00000000-0000-4000-8000-000000000203', 'Сайт на шаблоне под ключ', 'Сайты на шаблоне', 'Настройка и наполнение готовыми материалами, формы, базовая аналитика, проверка перед запуском и короткая инструкция.', 4000000, '7–14 рабочих дней', 2);
