# Inventory & Order Management — Backend (Phase 1)

FastAPI + SQLAlchemy 2.0 + PostgreSQL.

## Run with Docker (recommended)

From the repo root:

```bash
docker compose up --build
```

- API:  http://localhost:8000
- Docs: http://localhost:8000/docs  (interactive Swagger UI)

## Run locally (without Docker)

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                # point DATABASE_URL at your Postgres
# use localhost instead of the docker hostname `db`:
# DATABASE_URL=postgresql+psycopg2://inventory:inventory@localhost:5432/inventory
uvicorn app.main:app --reload
```

## Key design points

- **Atomic orders.** `POST /orders` runs in one transaction, locks the
  referenced product rows with `SELECT ... FOR UPDATE`, validates stock, then
  decrements inventory and computes the total from current prices. Insufficient
  stock → `400` and a full rollback (no inventory touched).
- **Integrity at the DB layer.** UNIQUE on `products.sku` and `customers.email`;
  CHECK constraints keep quantities/prices non-negative even under raw writes.
- **Money as `Decimal`** (`NUMERIC(12,2)`) — no float rounding error.
- **Order cancellation** (`DELETE /orders/{id}`) restores stock by default;
  pass `?restore_stock=false` to skip.

## Endpoints

| Method | Path                  | Purpose                              |
|--------|-----------------------|--------------------------------------|
| POST   | `/products`           | Create product                       |
| GET    | `/products`           | List products                        |
| GET    | `/products/{id}`      | Get one                              |
| PUT    | `/products/{id}`      | Update (partial)                     |
| DELETE | `/products/{id}`      | Delete                               |
| POST   | `/customers`          | Create customer                      |
| GET    | `/customers`          | List customers                       |
| GET    | `/customers/{id}`     | Get one                              |
| DELETE | `/customers/{id}`     | Delete (cascades orders)             |
| POST   | `/orders`             | Create order (transactional)         |
| GET    | `/orders`             | List orders                          |
| GET    | `/orders/{id}`        | Get one                              |
| DELETE | `/orders/{id}`        | Cancel; restores stock by default    |
