from sqlalchemy.orm import Session

from app.models.tables import Category

DEFAULT_CATEGORIES: list[tuple[str, str, str, str]] = [
    ("Food & Dining", "expense", "utensils", "ember"),
    ("Groceries", "expense", "shopping-cart", "mint"),
    ("Transport & Fuel", "expense", "car", "iris"),
    ("Utilities & Bills", "expense", "zap", "med"),
    ("Healthcare & Pharmacy", "expense", "heart", "crit"),
    ("Shopping & Apparel", "expense", "bag", "violet"),
    ("Subscriptions & Software", "expense", "repeat", "iris"),
    ("Insurance", "expense", "shield", "violet"),
    ("Housing & Rent", "expense", "home", "high"),
    ("Travel & Stay", "expense", "plane", "iris"),
    ("Entertainment", "expense", "film", "violet"),
    ("Personal Care & Grooming", "expense", "sparkles", "ember"),
    ("Family & Transfers", "expense", "users", "med"),
    ("Education & Courses", "expense", "book", "iris"),
    ("Pets", "expense", "paw", "mint"),
    ("Taxes & Fees", "expense", "receipt", "crit"),
    ("Salary & Payroll", "income", "wallet", "mint"),
    ("Interest & Dividends", "income", "trending-up", "mint"),
    ("Cashback & Refunds", "income", "rotate-ccw", "mint"),
    ("Reimbursements", "income", "arrow-down-left", "iris"),
    ("Self Transfer", "transfer", "arrow-left-right", "iris"),
    ("Credit Card Bill", "transfer", "credit-card", "iris"),
    ("Cash Withdrawal", "transfer", "banknote", "med"),
    ("Investments & Savings", "investment", "pie-chart", "violet"),
    ("Gold & Chit", "investment", "gem", "med"),
    ("Loan EMI", "expense", "landmark", "high"),
]


def ensure_default_categories(db: Session, *, user_id: int) -> list[Category]:
    existing = db.query(Category).filter(Category.user_id == user_id).all()
    if existing:
        return existing
    created: list[Category] = []
    for name, kind, icon, color in DEFAULT_CATEGORIES:
        cat = Category(
            user_id=user_id,
            name=name,
            kind=kind,
            icon=icon,
            color_token=color,
            is_system=True,
        )
        db.add(cat)
        created.append(cat)
    db.commit()
    return created


def serialize_category(cat: Category) -> dict:
    return {
        "id": cat.id,
        "parent_id": cat.parent_id,
        "name": cat.name,
        "kind": cat.kind,
        "icon": cat.icon,
        "color_token": cat.color_token,
        "is_system": cat.is_system,
    }
