import logging
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agents.advisor_graph import answer_financial_question, stream_advisor_agui
from app.auth.deps import get_current_user, get_db, get_settings
from app.core.config import Settings
from app.models.tables import User
from app.services.analytics import get_overview_analytics, resolve_date_range

logger = logging.getLogger("mintrail.overview")

router = APIRouter(prefix="/api/v1", tags=["overview"])


class AdvisorTurn(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    text: str = Field(max_length=4000)


class AdvisorQuestion(BaseModel):
    question: str = Field(min_length=2, max_length=1000)
    range: str | None = None
    date_from: date | None = None
    date_to: date | None = None
    history: list[AdvisorTurn] = Field(default_factory=list)


@router.get("/overview")
def overview_endpoint(
    range: str | None = Query(default=None),
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    account_id: int | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    start_d, end_d, label = resolve_date_range(
        preset=range,
        date_from=date_from,
        date_to=date_to,
        fy_start_month=user.fy_start_month,
        db=db,
        user_id=user.id,
    )
    return get_overview_analytics(
        db,
        user_id=user.id,
        start_date=start_d,
        end_date=end_d,
        account_id=account_id,
        label=label,
        cash_withdrawal_as_expense=user.cash_withdrawal_as_expense,
    )


@router.post("/advisor/ask")
async def advisor_ask(
    body: AdvisorQuestion,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    if settings.rate_limit_enabled and hasattr(request.app.state, "rate_limiter"):
        request.app.state.rate_limiter.check(
            bucket="advisor",
            identifier=f"user:{user.id}",
            limit=30,
            window_seconds=60.0,
        )
    start_d, end_d, _label = resolve_date_range(
        preset=body.range,
        date_from=body.date_from,
        date_to=body.date_to,
        fy_start_month=user.fy_start_month,
        db=db,
        user_id=user.id,
    )
    try:
        return await answer_financial_question(
            db=db,
            settings=settings,
            user=user,
            question=body.question,
            start_date=start_d,
            end_date=end_d,
            history=[{"role": h.role, "text": h.text} for h in body.history],
        )
    except Exception as exc:
        logger.exception("Advisor query failed")
        raise HTTPException(status_code=502, detail=f"AI assistant unavailable: {exc}") from exc


@router.post("/advisor/stream")
async def advisor_stream_agui(
    body: AdvisorQuestion,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> StreamingResponse:
    if settings.rate_limit_enabled and hasattr(request.app.state, "rate_limiter"):
        request.app.state.rate_limiter.check(
            bucket="advisor",
            identifier=f"user:{user.id}",
            limit=30,
            window_seconds=60.0,
        )
    start_d, end_d, _label = resolve_date_range(
        preset=body.range,
        date_from=body.date_from,
        date_to=body.date_to,
        fy_start_month=user.fy_start_month,
        db=db,
        user_id=user.id,
    )
    return StreamingResponse(
        stream_advisor_agui(
            db=db,
            settings=settings,
            user=user,
            question=body.question,
            start_date=start_d,
            end_date=end_d,
            history=[{"role": h.role, "text": h.text} for h in body.history],
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
