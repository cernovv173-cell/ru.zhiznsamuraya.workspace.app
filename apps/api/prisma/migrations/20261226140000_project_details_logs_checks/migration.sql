CREATE TABLE "workspace_project_work_logs" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "description" VARCHAR(5000) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_work_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_work_logs_fkey_project_id"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "workspace_project_work_logs_project_created_idx"
  ON "workspace_project_work_logs"("project_id", "created_at");

CREATE TABLE "workspace_project_checks" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "completed" BOOLEAN NOT NULL DEFAULT FALSE,
  "position" INTEGER NOT NULL DEFAULT 0,
  "is_custom" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_project_checks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_project_checks_fkey_project_id"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "workspace_project_checks_project_position_idx"
  ON "workspace_project_checks"("project_id", "position");

INSERT INTO "workspace_project_checks" ("id", "project_id", "title", "position", "is_custom")
SELECT gen_random_uuid(), project."id", checklist."title", checklist."position", FALSE
FROM "workspace_projects" AS project
CROSS JOIN (VALUES
  (0, 'Сверить страницы и материалы с задачей проекта'),
  (1, 'Проверить ссылки, кнопки и навигацию'),
  (2, 'Протестировать формы и отправку заявок (если есть)'),
  (3, 'Проверить отображение на телефоне и планшете'),
  (4, 'Проверить отображение в основных браузерах'),
  (5, 'Проверить тексты, изображения и контактные данные'),
  (6, 'Заполнить заголовки, описание и favicon'),
  (7, 'Проверить домен, HTTPS и перенаправления (если подключены)'),
  (8, 'Провести финальную проверку с заказчиком')
) AS checklist(position, title);
