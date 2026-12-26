# Сервер закрытой рабочей зоны

Express 5 + TypeScript + Zod + Prisma 7 + PostgreSQL. API привязано к `127.0.0.1` в режиме разработки и слушает порт `3000` по умолчанию. Параметры запуска задаются в неотслеживаемом `apps/api/.env`; шаблон — в `.env.example`.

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

`pnpm admin:password` запрашивает пароль скрытым вводом длиной не менее 12 символов и сохраняет только 16-байтовую соль и scrypt-хеш. При смене пароля также обновляется `SESSION_SECRET`, поэтому все активные сеансы завершаются. Реальный `.env` исключён из Git.

## Маршруты

- `GET /health` — проверка процесса.
- `GET /api/health` — проверка доступности БД.
- `GET /api/auth/session`, `POST /api/auth/login`, `POST /api/auth/logout` — серверная авторизация с HttpOnly-cookie.
- `GET /api/workspace` — сводные данные; `POST /api/workspace/clients` — новый клиент; `PATCH /api/workspace/clients/:clientId` — изменение карточки клиента и напоминания о следующем контакте.
- `GET` и `POST /api/workspace/clients/:clientId/interactions` — закрытая история звонков, сообщений и встреч клиента.
- `POST /api/workspace/projects`, `PATCH /api/workspace/projects/:projectId` — создание проекта и изменение его статуса/срока/шага.
- `POST /api/workspace/projects/:projectId/payments` и `/expenses` — записи поступлений и расходов.

Все `/api/workspace` маршруты требуют действующую администраторскую сессию. Попытки входа ограничены; cookie имеет срок 12 часов и флаг `Secure` в production. Разрешённые браузерные origin перечисляются через `WEB_ORIGINS` через запятую.

## База данных и проверки

Изменения схемы идут отдельными добавочными миграциями: существующие записи клиентов сохраняются, новые поля получают безопасные значения по умолчанию, а история общения хранится в отдельной связанной таблице. Перед применением миграций проверьте целевую схему: development и production используют общую базу проекта.

```sh
pnpm db:check
pnpm db:generate
pnpm db:migrate
pnpm typecheck
pnpm test
pnpm build
```

В режиме разработки API не запускает миграции автоматически. Для production используйте предусмотренный платформой способ запуска и задайте точный production origin в `WEB_ORIGINS`.
