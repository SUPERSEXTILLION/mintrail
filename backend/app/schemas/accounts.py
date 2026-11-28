from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, Field

AccountKind = Literal[
    "savings",
    "credit_card",
    "cash_wallet",
    "fd",
    "rd",
    "loan",
    "mortgage",
    "auto_loan",
    "other_liability",
    "stock",
    "mutual_fund",
    "crypto",
    "property",
    "vehicle",
    "epf",
    "gold",
    "chit",
    "other_asset",
]

LIABILITY_KINDS: frozenset[str] = frozenset(
    {"loan", "credit_card", "mortgage", "auto_loan", "other_liability"}
)


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    kind: AccountKind
    institution: str = Field(default="", max_length=120)
    account_mask: str = Field(default="", max_length=16)
    currency: str = Field(default="INR", max_length=8)
    is_liability: bool | None = None
    current_balance_minor: int | None = None
    balance_as_of: date | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class AccountUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    institution: str | None = Field(default=None, max_length=120)
    account_mask: str | None = Field(default=None, max_length=16)
    currency: str | None = Field(default=None, max_length=8)
    is_liability: bool | None = None
    current_balance_minor: int | None = None
    balance_as_of: date | None = None
    metadata: dict[str, Any] | None = None
    is_archived: bool | None = None


class ValuationCreate(BaseModel):
    as_of_date: date
    value_minor: int
    notes: str = Field(default="", max_length=500)
