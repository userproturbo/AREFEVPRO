# AREFEVPRO

Персональный технологический портал Олега Арефьева о путешествиях, роботах, FPV и AI. Версия v0.1.0-a хранит разделы и публикации в PostgreSQL.

## Локальный запуск

Рекомендуем **Node.js 24 LTS** и поставляемый с ним npm. Для v0.1.0-a используется Node.js **24.23.0** на macOS ARM64. В ветке Node.js 22 минимум по требованиям Prisma — **22.12**. Node.js 20 снята с поддержки, а установка зависимостей на ней выдаёт `EBADENGINE` из-за `@prisma/streams-local`, которому нужен Node.js 22+. [Выпуски Node.js](https://nodejs.org/en/about/previous-releases), [требования Prisma 7](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7), [требования Prisma Streams Local](https://www.npmjs.com/package/@prisma/streams-local/v/0.1.11).

Для локальной базы используйте Docker Compose или уже доступный PostgreSQL 18.

```bash
[ -e .env ] || cp .env.example .env
docker compose up --detach --wait db
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

Откройте [http://localhost:3000](http://localhost:3000). Compose публикует порт базы только на `127.0.0.1:55432` и хранит данные в именованном томе. `docker compose stop db` останавливает базу с сохранением данных. Для собственной локальной базы задайте `DATABASE_URL` и `TEST_DATABASE_URL` в `.env` и пропустите запуск Compose.

`npm ci` генерирует Prisma Client. `npm run db:migrate` применяет версионные SQL-миграции. `npm run db:seed` добавляет отсутствующие демонстрационные записи по фиксированным UUID и сохраняет правки существующих записей.

## Проверки

```bash
npm test
npm run test:integration
npm run lint
npm run typecheck
npm run build
```

Интеграционные тесты создают и удаляют собственную схему со случайным именем в локальной базе из `TEST_DATABASE_URL`. Сборка не обращается к БД. Для проверки собранного сайта с работающей базой выполните `npm start`.

[Концепция](CONCEPT.md) · [Дизайн-система](DESIGN.md) · [Архитектура](ARCHITECTURE.md) · [Дорожная карта](ROADMAP.md) · [Состояние](PROJECT_STATUS.md) · [История изменений](CHANGELOG.md)
