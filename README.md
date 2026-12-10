# Hook (web / PWA)

React + Vite + Supabase. Работает как сайт и ставится как приложение (PWA).

## Запуск
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # сборка в dist/
```

## Один раз в Supabase
Выполните `supabase/profile_media.sql` в SQL Editor (баннер + хранилище аватаров).

## Публикация (бесплатно, GitHub Pages)
1. Залейте проект в репозиторий GitHub (ветка `main`).
2. Settings → Pages → Source: **GitHub Actions**.
3. Каждый push в `main` собирает и публикует сайт сам (`.github/workflows/deploy.yml`).
4. Откройте `https://<ник>.github.io/<репозиторий>/` → в Chrome/Edge «Установить приложение».

Обновления подтягиваются автоматически: после нового деплоя приложение само перезагрузится.
