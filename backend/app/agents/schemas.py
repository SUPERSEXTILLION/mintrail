from typing import Literal

from pydantic import BaseModel, Field


class ExtractedTransactionItem(BaseModel):
    txn_date: str = Field(description="ISO date YYYY-MM-DD")
    value_date: str | None = None
    txn_time: str | None = None
    direction: Literal["debit", "credit"]
    amount: str = Field(description="Unsigned decimal amount string, e.g. '499.00'")
    running_balance: str | None = None
    status: Literal["success", "failed"] = "success"
    raw_narration: str = ""
    merchant_clean: str = ""
    upi_remark: str = ""
    payment_channel: Literal["upi", "ach", "neft", "imps", "pos", "atm", "card", "interest", "other"] = (
        "other"
    )
    utr_ref: str | None = None
    provider_txn_id: str | None = None


class StatementChunkOutput(BaseModel):
    provider: str = ""
    account_mask: str = ""
    period_start: str | None = None
    period_end: str | None = None
    opening_balance: str | None = None
    closing_balance: str | None = None
    rows: list[ExtractedTransactionItem] = Field(default_factory=list)


class SpreadsheetColumnMap(BaseModel):
    date_col: int
    narration_col: int
    debit_col: int | None = None
    credit_col: int | None = None
    amount_col: int | None = None
    direction_col: int | None = None
    balance_col: int | None = None
    ref_col: int | None = None


class CategoryAssignment(BaseModel):
    index: int
    category_name: str
    txn_type: Literal["expense", "income", "transfer", "investment_flow", "refund", "cash_withdrawal"] = (
        "expense"
    )
    confidence: float = Field(ge=0.0, le=1.0)


class CategoryBatchOutput(BaseModel):
    assignments: list[CategoryAssignment] = Field(default_factory=list)
