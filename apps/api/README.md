# Сервер закрытой рабочей зоны

Express 5 + TypeScript + Zod + Prisma 7 + PostgreSQL. API привязано к `127.0.0.1` в режиме разработки и слушает порт `3000` по умолчанию. Параметры запуска задаются в неотслеживаемом `apps/api/.env`; шаблон — в `.env.example`.

В production API-контейнер также раздаёт собранную Vite-рабочую зону с того же origin: страницы интерфейса и `/api/*` работают на одном домене, поэтому защищённая `SameSite=Strict` cookie остаётся первой стороной. Docker-сборка использует корень репозитория как build context и исключает `.env` и локальные зависимости через корневой `.dockerignore`. Runtime-origin `AMAZI_PUBLIC_URL` автоматически разрешён для собственного production-адреса приложения; для внешних браузерных origin (например, Preview и пользовательского домена) добавьте точный HTTPS-origin в `WEB_ORIGINS`. Секреты сборки и администраторские данные не входят в статические файлы.

## Первый запуск

```sh
cp .env.example .env
# Укажите DATABASE_URL, ADMIN_USERNAME и WEB_ORIGINS в .env
pnpm install --frozen-lockfile
pnpm admin:password
pnpm db:check
pnpm db:generate
pnpm db:migrate
pnpm dev
```

`pnpm admin:password` запрашивает пароль скрытым вводом длиной не менее 12 символов и сохраняет только 16-байтовую соль и scrypt-хеш. При смене пароля также обновляется `SESSION_SECRET`, поэтому все активные сеансы завершаются. Реальный `.env` исключён из Git. Для данных REG.RU задайте `CREDENTIALS_ENCRYPTION_KEY` — 32 случайных байта в hex (64 символа); не меняйте его, пока в базе есть зашифрованные доступы.

## Маршруты

- `GET /health` — проверка процесса.
- `GET /api/health` — проверка доступности БД.
- `GET /api/auth/session`, `POST /api/auth/login`, `POST /api/auth/logout` — серверная авторизация с HttpOnly-cookie.
- `GET /api/workspace` — сводные данные; `POST /api/workspace/clients` — новый клиент; `PATCH /api/workspace/clients/:clientId` — изменение карточки клиента и напоминания о следующем контакте.
- `GET` и `POST /api/workspace/clients/:clientId/interactions` — закрытая история звонков, сообщений и встреч клиента.
- `POST /api/workspace/projects`, `PATCH /api/workspace/projects/:projectId` — создание проекта и изменение его карточки: название, статус, срок, следующий шаг и заметки. Новый проект получает стандартный чек-лист, а при выборе шаблона — его наборы задач и проверок.
- `GET/POST /api/workspace/templates`, `PATCH/DELETE /api/workspace/templates/:templateId` — управление шаблонами проектов. Начальная миграция добавляет шаблоны для лендинга, сайта компании и интернет-магазина.
- `GET/POST /api/workspace/service-prices` и `PATCH /api/workspace/service-prices/:itemId` — внутренний каталог стартовых цен и сроков. Архивация выполняется через `PATCH { "active": false }`, поэтому позиции можно восстановить; новые проекты выбирают только активные услуги.
- `GET /api/public/service-prices` — публичная read-only версия активного прайса для рекламной страницы. Возвращает только название, категорию, описание, цену в копейках и ориентировочный срок; закрытые и архивные записи не передаются.
- `GET/POST /api/workspace/portfolio` и `PATCH /api/workspace/portfolio/:itemId` — закрытое управление примерами работ. Работу можно скрыть через `active: false`, не удаляя запись. `POST /api/workspace/portfolio/:itemId/image` принимает PNG/JPG/WebP до 8 МиБ, проверяет MIME по сигнатуре и сохраняет объект в managed storage; токены и ID объектов в интерфейс не передаются.
- `GET /api/public/portfolio` — публичный список только активных примеров. Обложки из managed storage отдаются через `GET /api/public/portfolio/:itemId/image`; скрытые карточки и их изображения недоступны публично.
- `POST /api/workspace/projects/:projectId/contacts`, `PATCH` и `DELETE /api/workspace/projects/:projectId/contacts/:contactId` — дополнительные контакты проекта: ФИО, телефон и вопрос для уточнения. Сводка `/api/workspace` возвращает их вместе с проектами.
- `GET` и `PATCH /api/workspace/projects/:projectId/regru-credentials` — отдельные доступы REG.RU для проекта. Пароль и логин хранятся вместе в зашифрованном виде AES-256-GCM, а расшифрованные значения доступны только через отдельный маршрут закрытой админки; сводка `/api/workspace` их не возвращает.
- `POST /api/workspace/projects/:projectId/work-logs` и `PATCH`/`DELETE /api/workspace/projects/:projectId/work-logs/:workLogId` — история выполненных работ и пояснения. Можно указывать время в минутах; сумма оплат минус расходы и трудозатраты отображаются в карточке раздельно, без автоматической оценки часа.
- `POST /api/workspace/projects/:projectId/checks`, `PATCH` и `DELETE /api/workspace/projects/:projectId/checks/:checkId` — пункты проверки готовности сайта. Можно отмечать стандартные пункты и добавлять/удалять собственные.
- Для `/api/workspace/projects/:projectId` доступны вложенные `tasks`, `approvals`, `materials`, `change-requests` и `renewals` (создание через `POST`, изменение записи через `PATCH`, удаление через `DELETE`). Это задачи со статусом/важностью/сроком, отправленные клиенту материалы на согласование, запрошенные у клиента материалы, новые пожелания с доплатой и дополнительным сроком, а также даты продления домена, хостинга и SSL.
- `/api/workspace/projects/:projectId/payment-stages` — плановые этапы оплаты (`POST`, `PATCH`, `DELETE`); `POST /:stageId/receive` в транзакции создаёт фактическое поступление и связывает его с этапом. Повторная отметка не создаёт второй платёж.
- `/api/workspace/projects/:projectId/estimate-items` — позиции предварительной сметы (`POST`, `PATCH`, `DELETE`). Документ для печати/PDF формируется на клиенте и не меняет согласованную стоимость проекта.
- `PATCH /api/workspace/projects/:projectId/files/:fileId/visibility` принимает `{ "clientVisible": boolean }`. Новые и существующие файлы по умолчанию скрыты от клиентского портала.
- `POST /api/workspace/projects/:projectId/payments` и `/expenses` — записи поступлений и расходов.
- `GET /api/workspace/projects/:projectId/files`, `POST` для загрузки и `GET/DELETE /api/workspace/projects/:projectId/files/:fileId...` — защищённые файлы проекта и привязки к задаче, материалу, согласованию или проверке. Загрузка принимает бинарный `application/octet-stream` до 10 МиБ, MIME сверяется с расширением; скачивание проходит через API после проверки администраторской сессии. Нужны `AMAZI_STORAGE_API_URL` (HTTPS либо внутренний HTTP-endpoint в зоне `.internal`) и `AMAZI_STORAGE_PROJECT_TOKEN` в окружении API; браузеру эти значения не передаются.
- `POST /api/workspace/projects/:projectId/approvals/:approvalId/share` и `DELETE` — создать или отозвать одноразовую клиентскую ссылку на согласование со сроком 1–30 дней.
- `POST /api/public/approvals/lookup` и `/respond` — публичная проверка/ответ клиента по секретному коду ссылки. Код выдаётся только при создании ссылки, в базе хранится его SHA-256-хеш; ответ отзывает ссылку.
- `POST /api/public/leads` — публично принимает имя, телефон, описание запроса, отметку согласия и необязательную площадку (`utmSource: "vk" | "max"`). Новый номер создаёт клиента со статусом `LEAD` и источником «Сайт „Жизнь самурая“» с меткой ВКонтакте/MAX, если она передана; повторный номер добавляет обращение в историю существующего клиента и ставит напоминание. Ответ не раскрывает данные клиента; есть honeypot, ограничение частоты, `no-store` и `no-referrer`.
- `POST /api/workspace/projects/:projectId/portal` и `DELETE` — выдать/заменить или отозвать ссылку read-only портала (1–30 дней). Ссылка содержит 256-битный случайный токен во фрагменте `/portal#…`; API никогда не возвращает сохранённый хеш.
- `POST /api/public/portals/lookup` и `/download` — публично прочитать безопасный набор полей проекта и скачать только файл с `clientVisible=true`. Финансы, контакты, задачи, внутренние заметки и подписи к файлам не возвращаются. Публичные ответы имеют `no-store`, `no-referrer` и `nosniff`.

Все `/api/workspace` маршруты требуют действующую администраторскую сессию. Попытки входа ограничены; cookie имеет срок 12 часов и флаг `Secure` в production. Разрешённые браузерные origin перечисляются через `WEB_ORIGINS` через запятую. Публичная форма заявки пишет прямо в общую базу рабочей зоны; перед распространением её ссылки владелец должен проверить текст уведомления о персональных данных и подготовить нужную политику конфиденциальности.

## База данных и проверки

Изменения схемы идут отдельными добавочными миграциями: существующие записи клиентов и проекты сохраняются. Миграция `20261227100000_project_planning_estimates_portal` добавляет плановые платежи, позиции сметы, клиентские ссылки и `client_visible` со значением `false` для всех уже загруженных файлов. Миграция `20261227110000_workspace_service_price_list` добавляет закрытый каталог услуг с тремя стартовыми ориентирами; цены и описания можно менять в разделе «Прайс услуг». Миграция `20261227120000_workspace_portfolio` создаёт каталог примеров, переносит в него текущую демонстрационную карточку и оставляет её существующую обложку на сайте. Файлы хранятся в управляемом object storage, в базе остаются закрытые метаданные; токены клиентских ссылок хранятся только как SHA-256-хеши. При добавлении новой миграции стандартный чек-лист автоматически создаётся и для уже существующих проектов. Перед применением миграций проверьте целевую схему: development и production используют общую базу проекта. Поскольку база общая, одинаковый `CREDENTIALS_ENCRYPTION_KEY` нужен каждой среде, которая читает эти данные; не публикуйте backend с другим ключом.

```sh
pnpm db:check
pnpm db:generate
pnpm db:migrate
pnpm typecheck
pnpm test
pnpm build
```

В режиме разработки API не запускает миграции автоматически. В production контейнер запускает миграции перед открытием порта, раздаёт фронтенд и API с одного origin, а закрытые данные остаются под администраторской авторизацией. Добавьте точный HTTPS-origin production-домена в `WEB_ORIGINS`.
