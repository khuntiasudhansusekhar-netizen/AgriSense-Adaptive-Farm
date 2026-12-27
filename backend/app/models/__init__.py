"""Central ORM model registry imported by Alembic `env.py`.

Domain models are imported here incrementally per stage so Alembic autogenerate
discovers every registered table cleanly.
"""

from app.database.base import Base
from app.models.auth import RefreshToken
from app.models.farms import Farm, FarmPlot
from app.models.users import (
    DEFAULT_ROLES,
    VENDOR_VERIFICATION_STATUSES,
    Address,
    BuyerProfile,
    FarmerProfile,
    Role,
    User,
    UserRole,
    VendorProfile,
)

__all__ = [
    "Base",
    "DEFAULT_ROLES",
    "VENDOR_VERIFICATION_STATUSES",
    "User",
    "Role",
    "UserRole",
    "RefreshToken",
    "FarmerProfile",
    "VendorProfile",
    "BuyerProfile",
    "Address",
    "Farm",
    "FarmPlot",
]
