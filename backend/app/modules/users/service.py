"""User self-service database operations scoped strictly to `current_user.id`."""

from __future__ import annotations

import uuid

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.users import Address, BuyerProfile, FarmerProfile, User, VendorProfile
from app.modules.auth.authorization import ResourceNotFoundError, verify_resource_owner
from app.modules.users.schemas import (
    AddressCreateRequest,
    BuyerProfileSummary,
    FarmerProfileSummary,
    UserMeResponse,
    VendorProfileSummary,
)


def get_user_me_profile(
    db: Session,
    current_user: User,
    roles: frozenset[str],
) -> UserMeResponse:
    """Return the authenticated user's own account, live DB roles, and role profiles."""
    farmer = db.get(FarmerProfile, current_user.id)
    vendor = db.get(VendorProfile, current_user.id)
    buyer = db.get(BuyerProfile, current_user.id)

    return UserMeResponse(
        id=current_user.id,
        full_name=current_user.full_name,
        email=current_user.email,
        phone=current_user.phone,
        roles=sorted(roles),
        is_active=current_user.is_active,
        email_verified=current_user.email_verified,
        phone_verified=current_user.phone_verified,
        preferred_lang=current_user.preferred_lang,
        created_at=current_user.created_at,
        updated_at=current_user.updated_at,
        farmer_profile=FarmerProfileSummary.model_validate(farmer) if farmer else None,
        vendor_profile=VendorProfileSummary.model_validate(vendor) if vendor else None,
        buyer_profile=BuyerProfileSummary.model_validate(buyer) if buyer else None,
    )


def list_user_addresses(db: Session, current_user: User) -> list[Address]:
    """List only addresses owned by `current_user` (never cross-user data)."""
    stmt = (
        select(Address)
        .where(Address.user_id == current_user.id)
        .order_by(Address.is_default.desc(), Address.created_at.desc())
    )
    return list(db.scalars(stmt).all())


def create_user_address(
    db: Session,
    current_user: User,
    payload: AddressCreateRequest,
) -> Address:
    """Create a delivery address owned by `current_user` atomically."""
    address = Address(
        user_id=current_user.id,
        label=payload.label,
        recipient_name=payload.recipient_name,
        phone=payload.phone,
        line1=payload.line1,
        line2=payload.line2,
        village_city=payload.village_city,
        district=payload.district,
        state=payload.state,
        pincode=payload.pincode,
        is_default=payload.is_default,
    )
    try:
        if payload.is_default:
            # Lock only the owning user row so concurrent default-address creations
            # for the same user serialize under READ COMMITTED without blocking other users.
            db.execute(
                select(User.id)
                .where(User.id == current_user.id)
                .with_for_update()
            ).scalar_one()
            db.execute(
                update(Address)
                .where(Address.user_id == current_user.id, Address.is_default.is_(True))
                .values(is_default=False)
            )
        db.add(address)
        db.commit()
        db.refresh(address)
    except Exception:
        db.rollback()
        raise
    return address


def get_user_address_by_id(
    db: Session,
    current_user: User,
    address_id: uuid.UUID,
) -> Address:
    """Fetch an address only if owned by `current_user`; return 404 otherwise."""
    stmt = select(Address).where(
        Address.id == address_id,
        Address.user_id == current_user.id,
    )
    address = db.scalar(stmt)
    if address is None:
        raise ResourceNotFoundError("Address not found.")

    # Defense-in-depth owner verification (default 404, no automatic admin bypass).
    verify_resource_owner(address.user_id, current_user)
    return address
