import re
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

_CURRENCY_CLEAN_RE = re.compile(r"[₹$€£,\s]")
_HUNDRED = Decimal("100")


def parse_to_minor(value: str | int | float | Decimal) -> int:
    """Convert a major-unit currency value into exact integer minor units (paise/cents)."""
    if isinstance(value, bool):
        raise ValueError("Boolean is not a valid monetary amount")
    if isinstance(value, int):
        return value * 100
    if isinstance(value, Decimal):
        dec = value
    elif isinstance(value, float):
        dec = Decimal(str(value))
    elif isinstance(value, str):
        cleaned = _CURRENCY_CLEAN_RE.sub("", value.strip())
        if not cleaned:
            raise ValueError("Empty monetary string")
        try:
            dec = Decimal(cleaned)
        except InvalidOperation as exc:
            raise ValueError(f"Invalid monetary value: {value!r}") from exc
    else:
        raise ValueError(f"Unsupported monetary value type: {type(value).__name__}")

    minor = (dec * _HUNDRED).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    return int(minor)


def minor_to_decimal(amount_minor: int) -> Decimal:
    return (Decimal(amount_minor) / _HUNDRED).quantize(Decimal("0.01"))


def format_minor(amount_minor: int) -> str:
    return f"{minor_to_decimal(amount_minor):.2f}"


def _group_indian_int(digits: str) -> str:
    if len(digits) <= 3:
        return digits
    last_three = digits[-3:]
    rest = digits[:-3]
    groups: list[str] = []
    while len(rest) > 2:
        groups.append(rest[-2:])
        rest = rest[:-2]
    if rest:
        groups.append(rest)
    groups.reverse()
    return ",".join(groups) + "," + last_three


def format_inr(amount_minor: int) -> str:
    sign = "-" if amount_minor < 0 else ""
    abs_minor = abs(amount_minor)
    rupees, paise = divmod(abs_minor, 100)
    return f"{sign}₹{_group_indian_int(str(rupees))}.{paise:02d}"
