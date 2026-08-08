# Пояснення: як виконано завдання (крок за кроком)

Документ описує, як сервіс із Лекції 4 було запаковано в контейнер із
multi-stage-збіркою та піднято разом із Postgres однією командою. Наведено не
лише «що зроблено», а й «чому саме так».

## 0. Стартова точка

На вході був мінімальний Express-сервіс (єдиний `index.js` у корені лише з
`GET /health`). Щоб відповідати вимогам завдання, його реструктуровано в теку
`src/` і додано другий ендпойнт `GET /users`, який читає дані з Postgres.

## 1. Структура сервісу (`src/`)

- `src/app.js` — створює й експортує Express-застосунок **без** відкриття порту
  та **без** підключення до БД. Завдяки цьому його можна імпортувати напряму в
  тестах.
- `src/server.js` — точка входу: викликає `initDb()`, запускає `app.listen()`,
  обробляє `SIGTERM`/`SIGINT` (graceful shutdown — Docker під час `down` шле
  `SIGTERM`).
- `src/db.js` — «лінивий» пул `pg` (з'єднання відкривається лише на першому
  запиті) + ідемпотентна ініціалізація таблиці `users` (`CREATE TABLE IF NOT
  EXISTS` та сідинг, тільки якщо таблиця порожня).
- `src/routes/health.js`, `src/routes/users.js` — самі ендпойнти.
- `test/app.test.js` — тести на `node:test` + `supertest`. Перевіряють
  `/health` та 404. **Не потребують БД**, тому виконуються під час збірки образу.

`/health` навмисно не залежить від БД: контейнер має ставати `healthy`, щойно
HTTP-сервер приймає з'єднання, незалежно від стану Postgres.

## 2. Dockerfile з multi-stage build

Дві стадії (`grep -c '^FROM' Dockerfile` → `2`):

**`builder`** (`node:22-slim`):
1. Копіює лише `package*.json` і робить `npm ci` — встановлює **всі** залежності,
   включно з dev (`supertest`).
2. Копіює решту коду (`COPY . .`) і виконує `npm test` — тести є «воротами»
   збірки: якщо вони падають, образ не збереться.

**`runner`** (`node:22-slim`):
1. Знову копіює `package*.json` і робить `npm ci --omit=dev` — **лише
   production-залежності**, без `supertest` і dev-інструментів.
2. `COPY --from=builder --chown=node:node /app/src ./src` — у фінальний образ
   потрапляє **тільки** перевірений вихідний код. Тести, Dockerfile,
   compose-файли, документація — ні.

Отже, у прод-образі немає ані dev-залежностей, ані тестів.

## 3. Порядок шарів під кеш

`package*.json` копіюються та `npm ci` запускається **до** `COPY . .`
(`grep -n 'COPY' Dockerfile`: `COPY package...` — рядок 12, `COPY . .` — рядок
16). Docker кешує шар зі встановленням залежностей за хешем `package*.json`, тож
зміна коду в `src/` не перевстановлює залежності.

**Перевірено на практиці:** після редагування `src/app.js` і повторної збірки
обидва рядки `RUN npm ci` та `RUN npm ci --omit=dev` показали `CACHED` —
перевстановлення не було, перезапустилися лише `COPY . .` і `npm test`.

## 4. Non-root

Фінальна стадія перемикається на вбудованого непривілейованого користувача
офіційного образу — `USER node` (uid 1000). Перевірка:

```bash
docker run --rm node-express-api:latest id -u   # → 1000 (≠ 0)
```

Файли копіюються з `--chown=node:node`, тож належать цьому користувачеві.

## 5. .dockerignore

Виключає `node_modules`, `.git`, `Dockerfile*`, `docker-compose*.yml`, `*.md`,
`.env*`, теки редакторів тощо — без цього контекст збірки тягнув би сотні
мегабайтів (насамперед локальні `node_modules`). Теку `test/` навмисно **не**
виключено: вона потрібна стадії `builder` для `npm test`, а у фінальний образ не
потрапляє, бо `runner` копіює лише `src/`.

## 6. HEALTHCHECK

У Dockerfile `HEALTHCHECK` б'є у власний `/health` через вбудований у Node
`fetch` (тому в slim-образі не потрібен `curl`):

```dockerfile
HEALTHCHECK ... CMD node -e "fetch('http://127.0.0.1:3000/health')
  .then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
```

Після `docker compose up -d` статус перевіряється так:

```bash
docker inspect --format '{{.State.Health.Status}}' express-api-1   # → healthy
```

## 7. docker-compose.yml (база, придатна для CI)

- Сервіс `api` (`build: .`) і сервіс `postgres` (`postgres:17`).
- Postgres має **іменований volume** `pgdata:/var/lib/postgresql/data`, тож дані
  переживають `docker compose down`.
- Postgres має власний `healthcheck` (`pg_isready`).
- `api` чекає на **готовність** БД через
  `depends_on: postgres: condition: service_healthy` — не просто на старт
  контейнера, а на реальну відповідь Postgres.
- База **не** містить bind-mount на `./src`, тому придатна для CI:

```bash
docker compose -f docker-compose.yml config | grep -c 'source: ./src'   # → 0
```

## 8. docker-compose.override.yml (dev)

Застосовується автоматично при `docker compose up` і додає лише dev-зручності:
bind-mount `./src:/app/src`, команду `npm run dev` (`node --watch`, hot-reload)
і публікацію порту `3000:3000`. Базовий файл лишається чистим для CI.

## 9. Секрети

Облікові дані БД передаються як **runtime `environment:`** у compose, а не через
`ENV` у Dockerfile — усе, що потрапляє в шар образу, лишається там назавжди.
Демо-креденшли тут не є справжнім секретом; для продакшену — Docker secrets або
зовнішній менеджер секретів.

## 10. Розміри образів (README)

| Образ                       | Dockerfile         | Розмір     |
| --------------------------- | ------------------ | ---------- |
| `node-express-api:latest`   | `Dockerfile`       | 231 MB     |
| `node-express-naive:latest` | `Dockerfile.naive` | 1.14 GB    |

Різниця ~5×: multi-stage-образ використовує `slim`-базу лише з
production-залежностями та вихідним кодом, тоді як «наївний» тягне повний
~1.1 ГБ образ `node:22`, усі dev-залежності й увесь контекст збірки.

## 11. Перевірка персистентності Postgres

```bash
docker compose exec -T postgres psql -U app -d appdb \
  -c "CREATE TABLE persistence_check (id serial PRIMARY KEY, note text);
      INSERT INTO persistence_check (note) VALUES ('survived the restart');"
docker compose down          # без -v — volume зберігається
docker compose up -d --wait
docker compose exec -T postgres psql -U app -d appdb -c "SELECT * FROM persistence_check;"
# рядок на місці → дані пережили перезапуск
```

## Підсумок за acceptance criteria

| Критерій | Статус |
| --- | --- |
| Multi-stage (`FROM`≥2, у runner `npm ci --omit=dev`) | ✅ |
| Кеш шарів (`COPY package` раніше за `COPY . .`) | ✅ |
| Non-root (`id -u` = 1000, є `USER`) | ✅ |
| `.dockerignore` містить `node_modules`, `.git` | ✅ |
| Healthcheck → `healthy` | ✅ |
| Стек однією командою, `/health` → 200 | ✅ |
| Дані Postgres переживають перезапуск | ✅ |
| База придатна для CI без override (0 bind-mount на `./src`) | ✅ |
| README з обома розмірами образів і поясненням | ✅ |
