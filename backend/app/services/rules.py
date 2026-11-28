import re

from sqlalchemy.orm import Session

from app.core.security import validate_regex_pattern
from app.models.tables import MerchantRule, Transaction


def rule_matches_transaction(rule: MerchantRule, txn: Transaction) -> bool:
    field_val = ""
    if rule.match_field == "merchant_clean":
        field_val = txn.merchant_clean or ""
    elif rule.match_field == "upi_remark":
        field_val = txn.upi_remark or ""
    else:
        field_val = txn.raw_narration or ""

    needle = (rule.pattern or "").strip()
    if not needle:
        return False

    if rule.match_type == "exact":
        return field_val.strip().lower() == needle.lower()
    if rule.match_type == "regex":
        try:
            validate_regex_pattern(needle)
            return re.search(needle, field_val, flags=re.IGNORECASE) is not None
        except (re.error, ValueError):
            return False
    return needle.lower() in field_val.lower()


def apply_rule_to_transaction(rule: MerchantRule, txn: Transaction) -> bool:
    if not rule_matches_transaction(rule, txn):
        return False
    if rule.category_id is not None:
        txn.category_id = rule.category_id
        txn.categorized_by = "rule"
        txn.confidence = 1.0
        txn.needs_review = False
    if rule.txn_type_override:
        txn.txn_type = rule.txn_type_override
    if rule.linked_asset_account_id is not None:
        txn.linked_asset_account_id = rule.linked_asset_account_id
    return True


def apply_rules_for_transactions(db: Session, *, user_id: int, transactions: list[Transaction]) -> int:
    rules = (
        db.query(MerchantRule)
        .filter(MerchantRule.user_id == user_id)
        .order_by(MerchantRule.priority.asc(), MerchantRule.id.asc())
        .all()
    )
    matched = 0
    for txn in transactions:
        for rule in rules:
            if apply_rule_to_transaction(rule, txn):
                matched += 1
                break
    return matched


def apply_single_rule_retroactively(db: Session, *, user_id: int, rule: MerchantRule) -> int:
    txns = db.query(Transaction).filter(Transaction.user_id == user_id).all()
    updated = 0
    for txn in txns:
        if apply_rule_to_transaction(rule, txn):
            updated += 1
    return updated


def serialize_rule(rule: MerchantRule) -> dict:
    return {
        "id": rule.id,
        "match_field": rule.match_field,
        "match_type": rule.match_type,
        "pattern": rule.pattern,
        "category_id": rule.category_id,
        "txn_type_override": rule.txn_type_override,
        "linked_asset_account_id": rule.linked_asset_account_id,
        "priority": rule.priority,
        "created_from_review": rule.created_from_review,
    }
