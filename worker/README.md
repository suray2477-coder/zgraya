# zgraya-api (Cloudflare Worker)

Джерела сервера `zgraya-api.suray2477.workers.dev`. GitHub Pages цю теку не використовує.

- `zgraya-api-worker.js` — головний файл (маршрути), імпортує `worker-auth.js`, `worker-i18n.js`, `voices_page.js`.
- `bundle.js` — зібраний один файл для вставки в редактор Cloudflare: `npx esbuild zgraya-api-worker.js --bundle --format=esm --minify --outfile=bundle.js`.
- Тести: `node test/test-auth.mjs`.
- Секрети/змінні: див. шапки файлів (AUTH_SECRET, GOOGLE_CLIENT_ID, TG_BOT_TOKEN, STATS_KEY, GEMINI_KEY, GCP_TTS_KEY…).
