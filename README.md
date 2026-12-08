# AREFEVPRO

Локальный прототип персонального технологического портала Олега Арефьева о путешествиях, роботах, FPV и AI. Включает главную, тематические разделы, публикации, общую ленту с фильтрами, поиск, закладки и страницу 404.

## Запуск

Нужны Node.js 20.9 или новее и npm. Сборка проверена на macOS ARM64 с Node.js 20.20.2.

```bash
npm ci
npm run dev
```

Откройте [http://localhost:3000](http://localhost:3000). Для проверки production-сборки выполните `npm run build` и `npm start`.

## Проверки

```bash
npm run lint
npm run typecheck
npm run build
```

## Демонстрационные данные

Добавляйте темы в `src/content/sections.ts`, материалы в `src/content/posts.ts`, а иллюстрации в `public/art`. Поиск работает по опубликованным демонстрационным записям. Закладки сохраняются в браузере.

[Концепция](CONCEPT.md) · [Дизайн-система](DESIGN.md) · [Архитектура](ARCHITECTURE.md) · [Дорожная карта](ROADMAP.md) · [Состояние](PROJECT_STATUS.md) · [История изменений](CHANGELOG.md)
