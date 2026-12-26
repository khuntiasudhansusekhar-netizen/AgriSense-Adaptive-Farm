"""Baseline database migration (enables pgcrypto for UUID generation).

PostGIS is intentionally deferred per Option A (Task 2.4).
Domain tables will be introduced incrementally starting in Task 3.1.

Revision ID: 0001_baseline
Revises:
Create Date: 2026-12-21
"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0001_baseline"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Enable pgcrypto for `gen_random_uuid()` primary keys."""
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")


def downgrade() -> None:
    """Safe no-op: keep pgcrypto installed to avoid breaking shared databases."""
    pass
