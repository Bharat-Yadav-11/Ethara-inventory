"""Database engine, session factory, and declarative base.

This module owns the single SQLAlchemy `Engine` for the process and exposes a
FastAPI dependency (`get_db`) that yields a scoped session per request and
guarantees it is closed afterward.
"""
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

# A single Engine per process manages the underlying connection pool.
# `pool_pre_ping` transparently recycles connections that the database may
# have dropped (common behind load balancers / after idle periods), which is
# important for long-running production services.
engine = create_engine(
    settings.DATABASE_URL,
    pool_size=settings.DB_POOL_SIZE,
    max_overflow=settings.DB_MAX_OVERFLOW,
    pool_pre_ping=settings.DB_POOL_PRE_PING,
    echo=settings.DB_ECHO,
    future=True,
)

# `expire_on_commit=False` keeps ORM objects usable after commit so we can
# serialize them into the API response without triggering a fresh query.
SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
    class_=Session,
)


class Base(DeclarativeBase):
    """Declarative base class for all ORM models."""


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency that yields a request-scoped database session.

    The session is always closed when the request finishes. Endpoint code is
    responsible for committing; uncommitted work is implicitly discarded on
    close, which keeps failed requests from leaking partial writes.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
