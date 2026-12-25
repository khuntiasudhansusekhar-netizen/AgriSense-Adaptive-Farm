"""Central ORM model registry imported by Alembic `env.py`.

Domain models will be imported here incrementally starting in Task 3.1
(users, roles, profiles, addresses), followed by farms, market, and IoT modules.
"""

from app.database.base import Base

__all__ = ["Base"]
