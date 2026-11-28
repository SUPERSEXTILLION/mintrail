from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user, get_db
from app.models.tables import Account, PortfolioValuation, User
from app.schemas.accounts import AccountCreate, AccountUpdate, ValuationCreate
from app.services.accounts import (
    add_valuation,
    create_account,
    list_accounts_with_summary,
    serialize_account,
    update_account,
)
from app.services.audit import record_audit

router = APIRouter(prefix="/api/v1/accounts", tags=["accounts"])


def _get_owned_account(db: Session, user_id: int, account_id: int) -> Account:
    acct = db.query(Account).filter(Account.id == account_id, Account.user_id == user_id).one_or_none()
    if acct is None:
        raise HTTPException(status_code=404, detail="Account not found")
    return acct


@router.get("")
def list_accounts(
    include_archived: bool = Query(default=False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return list_accounts_with_summary(db, user_id=user.id, include_archived=include_archived)


@router.post("", status_code=201)
def create_account_route(
    body: AccountCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    acct = create_account(db, user_id=user.id, payload=body)
    return serialize_account(acct)


@router.get("/{account_id}")
def get_account_route(
    account_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    acct = _get_owned_account(db, user.id, account_id)
    vals = (
        db.query(PortfolioValuation)
        .filter(PortfolioValuation.account_id == acct.id, PortfolioValuation.user_id == user.id)
        .order_by(PortfolioValuation.as_of_date.desc(), PortfolioValuation.id.desc())
        .limit(60)
        .all()
    )
    data = serialize_account(acct)
    data["valuations"] = [
        {
            "id": v.id,
            "as_of_date": v.as_of_date.isoformat(),
            "value_minor": v.value_minor,
            "source": v.source,
            "notes": v.notes,
        }
        for v in vals
    ]
    return data


@router.patch("/{account_id}")
def update_account_route(
    account_id: int,
    body: AccountUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    acct = _get_owned_account(db, user.id, account_id)
    updated = update_account(db, user_id=user.id, acct=acct, payload=body)
    return serialize_account(updated)


@router.delete("/{account_id}")
def archive_account_route(
    account_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    acct = _get_owned_account(db, user.id, account_id)
    acct.is_archived = True
    record_audit(
        db,
        user_id=user.id,
        action="account.archive",
        resource_type="account",
        resource_id=str(acct.id),
    )
    db.commit()
    return {"ok": True, "id": acct.id}


@router.post("/{account_id}/valuations", status_code=201)
def create_valuation_route(
    account_id: int,
    body: ValuationCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    acct = _get_owned_account(db, user.id, account_id)
    val = add_valuation(db, user_id=user.id, acct=acct, payload=body)
    return {
        "id": val.id,
        "account_id": acct.id,
        "as_of_date": val.as_of_date.isoformat(),
        "value_minor": val.value_minor,
        "notes": val.notes,
    }
