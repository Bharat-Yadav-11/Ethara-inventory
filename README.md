# Inventory & Order Management System

A production-ready, containerized full-stack application:

| Tier      | Stack                                   | Container        | Port (host) |
|-----------|-----------------------------------------|------------------|-------------|
| Frontend  | React (Vite) + Tailwind, served by Nginx| `frontend`       | `8080`      |
| Backend   | FastAPI + SQLAlchemy + Pydantic         | `backend`        | `8000`      |
| Database  | PostgreSQL 16                           | `db`             | `5432`      |

```
┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│   frontend   │      │   backend    │      │     db       │
│  Nginx :80   │─────▶│ FastAPI :8000│─────▶│ Postgres :5432│
│  (React SPA) │ HTTP │              │  SQL │  (pg_data vol)│
└──────────────┘      └──────────────┘      └──────────────┘
   browser calls          depends_on:           healthcheck:
   VITE_API_URL           db healthy            pg_isready
```

> The browser talks to the backend directly over `VITE_API_URL`. The
> `backend → db` link uses the internal compose hostname `db`.

---

## 1. Local startup with Docker Compose

### Prerequisites
- Docker Desktop (or Docker Engine + Compose v2) running.

### Steps

```bash
# 1. Clone and enter the project
cd inventory-management

# 2. Create your local environment file from the template
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
#    (the defaults work out of the box for local dev)

# 3. Build and start the whole stack
docker compose up --build
```

Then open:

| URL                              | What                                   |
|----------------------------------|----------------------------------------|
| http://localhost:8080            | The application UI                     |
| http://localhost:8000/docs       | Interactive API docs (Swagger UI)      |
| http://localhost:8000/health     | Backend liveness probe                 |

Startup ordering is automatic: `db` must report **healthy** (via `pg_isready`)
before `backend` starts, and `backend` must be healthy before `frontend`.

### Common commands

```bash
docker compose up --build -d      # start detached
docker compose ps                 # service status & health
docker compose logs -f backend    # tail backend logs
docker compose down               # stop (keeps the pg_data volume)
docker compose down -v            # stop AND wipe the database volume
docker compose build frontend     # rebuild a single service
```

> **Note:** the database lives in the named volume `pg_data`, so your data
> survives `docker compose down` and restarts. Use `down -v` only when you
> want a clean slate.

---

## 2. Environment variables

All configuration is supplied through the root `.env` file (git-ignored).
`.env.example` is the documented template.

| Variable            | Used by            | Purpose                                                                 |
|---------------------|--------------------|-------------------------------------------------------------------------|
| `POSTGRES_USER`     | db, backend        | Database username.                                                      |
| `POSTGRES_PASSWORD` | db, backend        | Database password. **Set a strong value in production.**                |
| `POSTGRES_DB`       | db, backend        | Database name.                                                          |
| `POSTGRES_PORT`     | db                 | Host port for Postgres (container always uses 5432).                   |
| `BACKEND_PORT`      | backend            | Host port for the API (container always uses 8000).                    |
| `CORS_ORIGINS`      | backend            | Comma-separated browser origins allowed by CORS.                       |
| `FRONTEND_PORT`     | frontend           | Host port for the UI (Nginx uses 80 inside the container).             |
| `VITE_API_URL`      | frontend (build)   | Base URL the browser uses to reach the backend. Baked in at build time.|

The backend's `DATABASE_URL` is **composed** inside `docker-compose.yml` from
the discrete `POSTGRES_*` variables, so the password is defined in exactly one
place.

---

## 3. Production deployment

The same images run anywhere. The only things that change between environments
are the environment variables — especially `VITE_API_URL` (frontend) and
`CORS_ORIGINS` (backend).

### 3a. Backend — Render / Railway / Fly.io

Deploy the `backend/` directory (it contains the `Dockerfile`). Set these
environment variables in the platform dashboard / config:

| Variable        | Production value (example)                                             |
|-----------------|-----------------------------------------------------------------------|
| `DATABASE_URL`  | The **managed Postgres** connection string the platform provides, rewritten to the SQLAlchemy+psycopg2 form (see note below). |
| `CORS_ORIGINS`  | Your deployed frontend URL, e.g. `https://inventory.vercel.app`       |

**DATABASE_URL note.** Managed providers hand you a URL like
`postgres://user:pass@host:5432/dbname`. SQLAlchemy + psycopg2 expects the
driver-qualified scheme:

```
postgresql+psycopg2://user:pass@host:5432/dbname?sslmode=require
```

Most hosted databases require TLS, hence `?sslmode=require`.

**Platform specifics**

- **Render** — "New → Web Service", point at the repo, set *Root Directory* to
  `backend`, runtime *Docker*. Add a Render PostgreSQL instance and copy its
  *Internal Connection String* into `DATABASE_URL` (rewriting the scheme).
- **Railway** — add a *PostgreSQL* plugin; reference its connection variable
  (e.g. `${{Postgres.DATABASE_URL}}`) in the backend service, rewriting the
  scheme. Railway injects `PORT`; the container already listens on 8000, so map
  accordingly or set the start command to honour `$PORT`.
- **Fly.io** — `fly launch` in `backend/`, `fly postgres create` then
  `fly postgres attach` (this sets `DATABASE_URL`). Set `CORS_ORIGINS` with
  `fly secrets set CORS_ORIGINS=https://your-frontend...`.

> Store the DB password as a **secret**, never in the repo.
> For schema migrations beyond Phase 1's `create_all`, introduce Alembic.

### 3b. Frontend — Vercel / Netlify

The frontend is a static build. You can either deploy the `frontend/`
Dockerfile (any container host) or use a static host:

**Vercel / Netlify (static build)**

| Setting           | Value            |
|-------------------|------------------|
| Base / Root dir   | `frontend`       |
| Build command     | `npm run build`  |
| Output directory  | `dist`           |
| Env var           | `VITE_API_URL = https://your-backend.onrender.com` |

Because `VITE_API_URL` is read at **build time** by Vite, you must set it in the
host's environment variables and **trigger a rebuild** after changing it.

For SPA routing on a static host, add a catch-all rewrite to `index.html`:
- **Vercel** — `vercel.json`: `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }`
- **Netlify** — `_redirects` file with: `/*  /index.html  200`

(The provided `nginx.conf` already handles this for the container deployment.)

### 3c. CORS once the deployed frontend URL is known

CORS is enforced by the backend. After the frontend is deployed and you know
its real URL:

1. Set the backend's `CORS_ORIGINS` to that exact origin (scheme + host, **no
   trailing slash, no path**), comma-separated if there are several:

   ```
   CORS_ORIGINS=https://inventory.vercel.app,https://www.myshop.com
   ```

2. Redeploy / restart the backend so the new value is picked up
   (`app/config.py` reads it at startup and `app/main.py` feeds it to
   `CORSMiddleware`).

Notes:
- Origins must match **exactly** — `https://app.com` ≠ `https://www.app.com` and
  `http` ≠ `https`.
- The Vercel preview URLs change per deploy; add your stable production domain,
  and a preview pattern only if you need previews to call the live API.
- Avoid `allow_origins=["*"]` together with credentials — the browser rejects
  that combination. Keep an explicit allow-list.

---

## 4. Deployment checklist

- [ ] `.env` created from `.env.example`; **strong** `POSTGRES_PASSWORD` set.
- [ ] `.env` is git-ignored and never committed (verify with `git status`).
- [ ] Managed Postgres provisioned; `DATABASE_URL` uses
      `postgresql+psycopg2://…?sslmode=require`.
- [ ] Backend deployed; `GET /health` returns `{"status":"ok"}`.
- [ ] Frontend `VITE_API_URL` points at the deployed backend; rebuilt after set.
- [ ] Backend `CORS_ORIGINS` set to the deployed frontend origin; backend
      restarted.
- [ ] SPA fallback configured on the frontend host (nginx.conf / vercel.json /
      _redirects).
- [ ] End-to-end smoke test against production: create a product → create a
      customer → place an order → confirm stock decremented and an
      over-quantity order is rejected with a clear message.
- [ ] (Recommended) Replace startup `create_all` with Alembic migrations.
- [ ] (Recommended) Restrict or remove the public Postgres port mapping in prod.

---

## Project layout

```
inventory-management/
├── docker-compose.yml        # 3-service orchestration (db, backend, frontend)
├── .env.example              # Environment template
├── .gitignore
├── README.md                 # (this file)
├── backend/
│   ├── Dockerfile            # Multi-stage Python build
│   ├── requirements.txt
│   ├── .dockerignore
│   └── app/                  # database.py, models.py, schemas.py, main.py, config.py
└── frontend/
    ├── Dockerfile            # Node build → Nginx serve
    ├── nginx.conf            # SPA routing + asset caching
    ├── package.json
    ├── .dockerignore
    └── src/                  # App.jsx, components/, api/, context/, utils/
```
