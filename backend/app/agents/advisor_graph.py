from datetime import date

from sqlalchemy.orm import Session

from app.agents.models import GeminiClient, estimate_cost_usd, resolve_model_tiers
from app.core.config import Settings
from app.core.money import format_inr
from app.models.tables import User
from app.services.analytics import get_overview_analytics


async def answer_financial_question(
    *,
    db: Session,
    settings: Settings,
    user: User,
    question: str,
    start_date: date,
    end_date: date,
    gemini: GeminiClient | None = None,
) -> dict:
    overview = get_overview_analytics(db, user_id=user.id, start_date=start_date, end_date=end_date)
    kpis = overview["kpis"]
    context = {
        "period": overview["range"],
        "net_worth": format_inr(kpis["net_worth_minor"]),
        "inflow": format_inr(kpis["inflow_minor"]),
        "true_spend": format_inr(kpis["true_spend_minor"]),
        "net_savings": format_inr(kpis["net_savings_minor"]),
        "savings_rate_pct": kpis["savings_rate_pct"],
        "investments_added": format_inr(kpis["investments_minor"]),
        "top_categories": [
            {"category": c["name"], "spend": format_inr(c["amount_minor"]), "count": c["count"]}
            for c in overview["categories"][:8]
        ],
        "top_merchants": [
            {"merchant": m["merchant"], "spend": format_inr(m["amount_minor"]), "count": m["count"]}
            for m in overview["top_merchants"][:8]
        ],
        "recurring_monthly_total": format_inr(overview["recurring_summary"]["monthly_commitment_minor"]),
    }

    models = resolve_model_tiers(settings, user.model_overrides_json)
    advisor_model = models["advisor"]
    if not settings.gcp_project_id and gemini is None:
        # Offline fallback summary when Vertex AI GCP_PROJECT_ID is not configured yet
        top_cat = overview["categories"][0]["name"] if overview["categories"] else "N/A"
        answer = (
            f"For {start_date.isoformat()} to {end_date.isoformat()}: "
            f"Inflow was {context['inflow']}, true spend was {context['true_spend']} "
            f"(top category: {top_cat}), investments added were {context['investments_added']}, "
            f"and net worth stands at {context['net_worth']}. "
            "Configure GCP_PROJECT_ID with Google ADC to unlock full Vertex AI Gemini 4 Neon analysis."
        )
        return {"answer": answer, "model": "offline-summary", "estimated_cost_usd": 0.0}

    client = gemini or GeminiClient(
        project_id=settings.gcp_project_id,
        location=settings.vertex_location,
    )
    answer, usage = await client.generate_advisor_answer(
        question=question,
        context_summary=context,
        model_id=advisor_model,
    )
    cost = estimate_cost_usd(advisor_model, usage.get("input_tokens", 0), usage.get("output_tokens", 0))
    return {"answer": answer, "model": advisor_model, "estimated_cost_usd": cost}
