"""Add budgets and financial_goals tables for Plan feature.

Revision ID: 0002_plan_tables
Revises: 0001_initial
Create Date: 2026-11-29 02:30:00
"""

from alembic import op
from app.models.tables import Budget, FinancialGoal

revision = "0002_plan_tables"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    Budget.__table__.create(bind=bind, checkfirst=True)
    FinancialGoal.__table__.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    FinancialGoal.__table__.drop(bind=bind, checkfirst=True)
    Budget.__table__.drop(bind=bind, checkfirst=True)
