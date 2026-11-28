import pytest

from app.core.money import format_inr, format_minor, minor_to_decimal, parse_to_minor


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("35560.00", 3556000),
        ("35,560.00", 3556000),
        ("₹1,54,724.00", 15472400),
        ("93.75", 9375),
        ("-344.92", -34492),
        (100, 10000),
        (0, 0),
        ("0.01", 1),
    ],
)
def test_parse_to_minor_is_exact(raw, expected):
    assert parse_to_minor(raw) == expected


def test_parse_rejects_invalid_strings():
    with pytest.raises(ValueError):
        parse_to_minor("not-a-number")


def test_minor_to_decimal_and_formatters():
    assert str(minor_to_decimal(3556000)) == "35560.00"
    assert format_minor(3556000) == "35560.00"
    assert format_inr(3556000) == "₹35,560.00"
    assert format_inr(15472400) == "₹1,54,724.00"
    assert format_inr(1250000000) == "₹1,25,00,000.00"
    assert format_inr(-34492) == "-₹344.92"
