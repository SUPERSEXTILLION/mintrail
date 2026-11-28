from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

import httpx
from sqlalchemy.orm import Session

from app.models.tables import FxRate

SUPPORTED_CURRENCIES: tuple[str, ...] = (
    "INR",
    "USD",
    "EUR",
    "GBP",
    "AED",
    "SGD",
    "CAD",
    "AUD",
    "JPY",
    "CHF",
)

# Conservative USD-pivot static fallback rates (1 USD = X quote currency) so offline vaults always convert
DEFAULT_USD_RATES: dict[str, Decimal] = {
    "USD": Decimal("1.0"),
    "INR": Decimal("84.50"),
    "EUR": Decimal("0.92"),
    "GBP": Decimal("0.79"),
    "AED": Decimal("3.6725"),
    "SGD": Decimal("1.34"),
    "CAD": Decimal("1.39"),
    "AUD": Decimal("1.53"),
    "JPY": Decimal("154.0"),
    "CHF": Decimal("0.88"),
}

_FRANKFURTER_URL = "https://api.frankfurter.dev/v1/latest?base=USD"


def get_usd_rates(db: Session) -> tuple[dict[str, Decimal], dict[str, dict]]:
    """Return merged USD-pivot Decimal rate map and metadata per currency."""
    rates = dict(DEFAULT_USD_RATES)
    meta: dict[str, dict] = {
        cur: {"rate_per_usd": str(val), "source": "default", "updated_at": None}
        for cur, val in DEFAULT_USD_RATES.items()
    }
    rows = db.query(FxRate).filter(FxRate.base_currency == "USD").all()
    for row in rows:
        cur = row.quote_currency.strip().upper()
        try:
            dec = Decimal(row.rate_str)
            if dec > 0:
                rates[cur] = dec
                meta[cur] = {
                    "rate_per_usd": str(dec),
                    "source": row.source,
                    "updated_at": row.updated_at.isoformat() if row.updated_at else None,
                }
        except InvalidOperation:
            continue
    return rates, meta


def convert_minor(
    amount_minor: int,
    from_currency: str,
    to_currency: str,
    usd_rates: dict[str, Decimal],
) -> int:
    """Convert integer minor units between two currencies using exact Decimal arithmetic."""
    src = (from_currency or "INR").strip().upper()
    dst = (to_currency or "INR").strip().upper()
    if src == dst or amount_minor == 0:
        return amount_minor
    r_src = usd_rates.get(src)
    r_dst = usd_rates.get(dst)
    if not r_src or not r_dst or r_src <= 0:
        return amount_minor
    converted = (Decimal(amount_minor) * r_dst / r_src).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    return int(converted)


def upsert_fx_rate(
    db: Session, *, quote_currency: str, rate_per_usd: Decimal, source: str = "manual"
) -> FxRate:
    cur = quote_currency.strip().upper()
    if rate_per_usd <= 0:
        raise ValueError("FX rate must be positive")
    now = datetime.now(UTC)
    row = db.query(FxRate).filter(FxRate.base_currency == "USD", FxRate.quote_currency == cur).one_or_none()
    if row is None:
        row = FxRate(
            base_currency="USD",
            quote_currency=cur,
            rate_str=str(rate_per_usd),
            source=source,
            updated_at=now,
        )
        db.add(row)
    else:
        row.rate_str = str(rate_per_usd)
        row.source = source
        row.updated_at = now
    return row


async def refresh_live_fx_rates(db: Session) -> dict[str, dict]:
    """Fetch keyless ECB/Frankfurter FX rates (base=USD) and cache them in SQLite."""
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.get(_FRANKFURTER_URL)
        resp.raise_for_status()
        payload = resp.json()

    raw_rates = payload.get("rates") or {}
    if not isinstance(raw_rates, dict) or not raw_rates:
        raise ValueError("FX provider returned empty rates")

    upsert_fx_rate(db, quote_currency="USD", rate_per_usd=Decimal("1.0"), source="frankfurter")
    for cur, val in raw_rates.items():
        code = str(cur).strip().upper()
        if code in SUPPORTED_CURRENCIES:
            upsert_fx_rate(db, quote_currency=code, rate_per_usd=Decimal(str(val)), source="frankfurter")
    db.commit()
    _, meta = get_usd_rates(db)
    return meta
