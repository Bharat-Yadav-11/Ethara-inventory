from __future__ import annotations

from decimal import Decimal

from fastapi import Depends, FastAPI, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas
from app.config import settings
from app.database import Base, engine, get_db

app = FastAPI(title=settings.API_TITLE, version=settings.API_VERSION)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    # For a small service this is sufficient. For a larger one, replace with
    # Alembic migrations and remove create_all.
    Base.metadata.create_all(bind=engine)


@app.get("/health", tags=["meta"])
def health() -> dict[str, str]:
    return {"status": "ok"}


# ===========================================================================
# Products
# ===========================================================================


@app.post(
    "/products",
    response_model=schemas.ProductOut,
    status_code=status.HTTP_201_CREATED,
    tags=["products"],
)
def create_product(
    payload: schemas.ProductCreate, db: Session = Depends(get_db)
) -> models.Product:
    product = models.Product(**payload.model_dump())
    db.add(product)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A product with SKU '{payload.sku}' already exists.",
        )
    db.refresh(product)
    return product


@app.get(
    "/products",
    response_model=list[schemas.ProductOut],
    tags=["products"],
)
def list_products(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
) -> list[models.Product]:
    stmt = select(models.Product).order_by(models.Product.id).offset(skip).limit(limit)
    return list(db.scalars(stmt).all())


def _get_product_or_404(db: Session, product_id: int) -> models.Product:
    product = db.get(models.Product, product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product {product_id} not found.",
        )
    return product


@app.get(
    "/products/{product_id}",
    response_model=schemas.ProductOut,
    tags=["products"],
)
def get_product(
    product_id: int, db: Session = Depends(get_db)
) -> models.Product:
    return _get_product_or_404(db, product_id)


@app.put(
    "/products/{product_id}",
    response_model=schemas.ProductOut,
    tags=["products"],
)
def update_product(
    product_id: int,
    payload: schemas.ProductUpdate,
    db: Session = Depends(get_db),
) -> models.Product:
    product = _get_product_or_404(db, product_id)

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No fields provided to update.",
        )
    for field, value in updates.items():
        setattr(product, field, value)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Update violates a uniqueness constraint (SKU already in use).",
        )
    db.refresh(product)
    return product


@app.delete(
    "/products/{product_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["products"],
)
def delete_product(product_id: int, db: Session = Depends(get_db)) -> Response:
    product = _get_product_or_404(db, product_id)
    try:
        db.delete(product)
        db.commit()
    except IntegrityError:
        db.rollback()
        # ON DELETE RESTRICT on order_items prevents orphaning historical orders.
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Product {product_id} cannot be deleted because it is "
                "referenced by one or more orders."
            ),
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ===========================================================================
# Customers
# ===========================================================================


@app.post(
    "/customers",
    response_model=schemas.CustomerOut,
    status_code=status.HTTP_201_CREATED,
    tags=["customers"],
)
def create_customer(
    payload: schemas.CustomerCreate, db: Session = Depends(get_db)
) -> models.Customer:
    customer = models.Customer(**payload.model_dump())
    db.add(customer)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A customer with email '{payload.email}' already exists.",
        )
    db.refresh(customer)
    return customer


@app.get(
    "/customers",
    response_model=list[schemas.CustomerOut],
    tags=["customers"],
)
def list_customers(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
) -> list[models.Customer]:
    stmt = (
        select(models.Customer)
        .order_by(models.Customer.id)
        .offset(skip)
        .limit(limit)
    )
    return list(db.scalars(stmt).all())


def _get_customer_or_404(db: Session, customer_id: int) -> models.Customer:
    customer = db.get(models.Customer, customer_id)
    if customer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Customer {customer_id} not found.",
        )
    return customer


@app.get(
    "/customers/{customer_id}",
    response_model=schemas.CustomerOut,
    tags=["customers"],
)
def get_customer(
    customer_id: int, db: Session = Depends(get_db)
) -> models.Customer:
    return _get_customer_or_404(db, customer_id)


@app.delete(
    "/customers/{customer_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["customers"],
)
def delete_customer(customer_id: int, db: Session = Depends(get_db)) -> Response:
    customer = _get_customer_or_404(db, customer_id)
    # Cascade removes the customer's orders and their items.
    db.delete(customer)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ===========================================================================
# Orders  — the transactional core
# ===========================================================================


@app.post(
    "/orders",
    response_model=schemas.OrderOut,
    status_code=status.HTTP_201_CREATED,
    tags=["orders"],
)
def create_order(
    payload: schemas.OrderCreate, db: Session = Depends(get_db)
) -> models.Order:
    """Create an order atomically.

    Steps, all inside one transaction:
      1. Verify the customer exists.
      2. Lock every referenced product row (`FOR UPDATE`) so concurrent orders
         cannot race on the same stock.
      3. Validate stock for each line; if any line exceeds availability, raise
         400 — the transaction is rolled back and no inventory is touched.
      4. Decrement stock, build order + line items, compute the total from
         current product prices, and commit.
    """
    customer = db.get(models.Customer, payload.customer_id)
    if customer is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Customer {payload.customer_id} does not exist.",
        )

    requested = {item.product_id: item.quantity for item in payload.items}

    # Lock all needed product rows up front, ordered by id to avoid deadlocks
    # between concurrent transactions touching the same products.
    stmt = (
        select(models.Product)
        .where(models.Product.id.in_(requested.keys()))
        .order_by(models.Product.id)
        .with_for_update()
    )
    products = {p.id: p for p in db.scalars(stmt).all()}

    # Any product id that wasn't found is invalid input.
    missing = set(requested) - set(products)
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown product id(s): {sorted(missing)}.",
        )

    # Validate availability before mutating anything.
    shortages = []
    for product_id, qty in requested.items():
        product = products[product_id]
        if qty > product.quantity:
            shortages.append(
                f"'{product.name}' (SKU {product.sku}): requested {qty}, "
                f"only {product.quantity} in stock"
            )
    if shortages:
        # Nothing has been written; rollback releases the row locks cleanly.
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Insufficient stock for: " + "; ".join(shortages),
        )

    order = models.Order(customer_id=customer.id, total_amount=Decimal("0.00"))
    total = Decimal("0.00")
    for product_id, qty in requested.items():
        product = products[product_id]
        product.quantity -= qty  # safe: validated above, row is locked
        unit_price = product.price
        total += unit_price * qty
        order.items.append(
            models.OrderItem(
                product_id=product.id,
                quantity=qty,
                unit_price=unit_price,
            )
        )

    order.total_amount = total
    db.add(order)

    try:
        db.commit()
    except IntegrityError:
        # Defensive: the CHECK (quantity >= 0) constraint is a last line of
        # defense should application-level validation ever be bypassed.
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Order failed a database integrity constraint.",
        )

    db.refresh(order)
    return order


@app.get(
    "/orders",
    response_model=list[schemas.OrderOut],
    tags=["orders"],
)
def list_orders(
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
) -> list[models.Order]:
    stmt = (
        select(models.Order)
        .order_by(models.Order.id.desc())
        .offset(skip)
        .limit(limit)
    )
    return list(db.scalars(stmt).all())


def _get_order_or_404(db: Session, order_id: int) -> models.Order:
    order = db.get(models.Order, order_id)
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Order {order_id} not found.",
        )
    return order


@app.get(
    "/orders/{order_id}",
    response_model=schemas.OrderOut,
    tags=["orders"],
)
def get_order(order_id: int, db: Session = Depends(get_db)) -> models.Order:
    return _get_order_or_404(db, order_id)


@app.delete(
    "/orders/{order_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["orders"],
)
def cancel_order(
    order_id: int,
    db: Session = Depends(get_db),
    restore_stock: bool = Query(
        True,
        description="If true (default), return each line's quantity to product stock.",
    ),
) -> Response:
    """Cancel (delete) an order, optionally restoring inventory.

    Stock restoration locks the affected product rows so the increments don't
    race with concurrent orders. The whole operation is one transaction.
    """
    order = _get_order_or_404(db, order_id)

    if restore_stock and order.items:
        product_ids = [item.product_id for item in order.items]
        lock_stmt = (
            select(models.Product)
            .where(models.Product.id.in_(product_ids))
            .order_by(models.Product.id)
            .with_for_update()
        )
        locked = {p.id: p for p in db.scalars(lock_stmt).all()}
        for item in order.items:
            product = locked.get(item.product_id)
            if product is not None:  # product may have been deleted since
                product.quantity += item.quantity

    db.delete(order)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
