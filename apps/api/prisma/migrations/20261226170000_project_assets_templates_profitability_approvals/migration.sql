ALTER TABLE "workspace_project_work_logs"
  ADD COLUMN "duration_minutes" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "workspace_project_work_logs_duration_nonnegative"
    CHECK ("duration_minutes" >= 0);

ALTER TABLE "workspace_project_approvals"
  ADD COLUMN "share_token_hash" VARCHAR(64),
  ADD COLUMN "share_expires_at" TIMESTAMPTZ(3);
CREATE UNIQUE INDEX "workspace_project_approvals_share_token_hash_key"
  ON "workspace_project_approvals"("share_token_hash");

CREATE TYPE "project_file_context_type" AS ENUM ('PROJECT', 'TASK', 'MATERIAL', 'APPROVAL', 'CHECK');
CREATE TABLE "workspace_project_files" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "storage_object_id" UUID NOT NULL,
  "file_name" VARCHAR(255) NOT NULL,
  "content_type" VARCHAR(160) NOT NULL,
  "size_bytes" BIGINT NOT NULL,
  "caption" VARCHAR(500) NOT NULL DEFAULT '',
  "context_type" "project_file_context_type" NOT NULL DEFAULT 'PROJECT',
  "context_id" UUID,
  "context_title" VARCHAR(200),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_files_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_files_storage_object_id_key" UNIQUE ("storage_object_id"),
  CONSTRAINT "workspace_project_files_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "workspace_project_files_size_positive"
    CHECK ("size_bytes" > 0),
  CONSTRAINT "workspace_project_files_context_consistent"
    CHECK (("context_type" = 'PROJECT' AND "context_id" IS NULL) OR ("context_type" <> 'PROJECT' AND "context_id" IS NOT NULL))
);
CREATE INDEX "workspace_project_files_project_created_idx"
  ON "workspace_project_files"("project_id", "created_at");
CREATE INDEX "workspace_project_files_project_context_idx"
  ON "workspace_project_files"("project_id", "context_type", "context_id");

CREATE TABLE "workspace_project_templates" (
  "id" UUID NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "description" VARCHAR(500) NOT NULL DEFAULT '',
  "task_titles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "check_titles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_templates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_templates_title_key" UNIQUE ("title")
);

INSERT INTO "workspace_project_templates" ("id", "title", "description", "task_titles", "check_titles") VALUES
  ('00000000-0000-4000-8000-000000000101', 'Лендинг', 'Одностраничный сайт для презентации услуги и сбора заявок.',
    ARRAY['Уточнить цель страницы и целевую аудиторию', 'Собрать структуру и оффер', 'Получить тексты, логотип и фотографии', 'Подготовить макет первого экрана', 'Сверстать страницу и форму заявки', 'Проверить отправку заявки и аналитику'],
    ARRAY['Сверить оффер и структуру с задачей проекта', 'Проверить все ссылки и кнопки', 'Отправить тестовую заявку и проверить её получение', 'Проверить мобильную версию', 'Проверить тексты, контакты и изображения', 'Добавить favicon и базовые мета-теги', 'Проверить HTTPS и домен', 'Получить согласование заказчика']),
  ('00000000-0000-4000-8000-000000000102', 'Сайт компании', 'Многостраничный сайт с описанием компании, услуг и контактами.',
    ARRAY['Собрать материалы и требования', 'Согласовать карту страниц', 'Подготовить дизайн ключевых страниц', 'Сверстать страницы и навигацию', 'Добавить форму обратной связи', 'Проверить SEO и аналитику'],
    ARRAY['Проверить состав и порядок страниц', 'Проверить навигацию и внутренние ссылки', 'Проверить формы и письма', 'Проверить телефон, планшет и основные браузеры', 'Вычитать тексты и проверить контакты', 'Настроить заголовки, описание и favicon', 'Проверить HTTPS, домен и перенаправления', 'Провести финальную проверку с заказчиком']),
  ('00000000-0000-4000-8000-000000000103', 'Интернет-магазин', 'Каталог товаров, корзина, оформление заказа и основные сценарии покупки.',
    ARRAY['Согласовать каталог, категории и фильтры', 'Получить карточки товаров и изображения', 'Подготовить макет каталога и карточки товара', 'Реализовать каталог, поиск и фильтры', 'Реализовать корзину и оформление заказа', 'Настроить уведомления о заказе', 'Протестировать сценарии покупки'],
    ARRAY['Проверить категории, поиск и фильтры', 'Проверить карточки и цены товаров', 'Проверить добавление и удаление из корзины', 'Оформить тестовый заказ и проверить уведомления', 'Проверить мобильное оформление заказа', 'Проверить тексты, контакты и юридические ссылки', 'Проверить HTTPS и домен', 'Получить согласование заказчика']);
