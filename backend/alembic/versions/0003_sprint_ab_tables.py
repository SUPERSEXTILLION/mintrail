"""Add ai_usage_logs and fx_rates tables for chat telemetry and multi-currency FX.

Revision ID: 0003_sprint_ab_tables
Revises: 0002_plan_tables
Create Date: 2026-11-29 03:00:00
"""

from alembic import op
from app.models.tables import AiUsageLog, FxRate

revision = "0003_sprint_ab_tables"
down_revision = "0002_plan_tables"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    AiUsageLog.__table__.create(bind=bind, checkfirst=True)
    FxRate.__table__.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    FxRate.__table__.drop(bind=bind, checkfirst=True)
    AiUsageLog.__table__.drop(bind=bind, checkfirst=True)
