import asyncio
import json
from dataclasses import dataclass
from typing import Any

from app.agents.schemas import CategoryBatchOutput, SpreadsheetColumnMap, StatementChunkOutput
from app.core.config import Settings

# Approximate USD cost per 1M tokens (input, output) for local telemetry estimation
MODEL_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "hydrogen": (0.10, 0.40),
    "argon": (0.35, 1.40),
    "carbon": (0.75, 3.00),
    "neon": (2.50, 10.00),
}


def resolve_model_tiers(settings: Settings, overrides: dict | None = None) -> dict[str, str]:
    ov = overrides or {}
    return {
        "fast": str(ov.get("fast") or settings.gemini_model_fast),
        "vision": str(ov.get("vision") or settings.gemini_model_vision),
        "reconciler": str(ov.get("reconciler") or settings.gemini_model_reconciler),
        "advisor": str(ov.get("advisor") or settings.gemini_model_advisor),
    }


def estimate_cost_usd(model_id: str, input_tokens: int, output_tokens: int) -> float:
    lowered = model_id.lower()
    in_rate, out_rate = (0.35, 1.40)
    for tier_key, rates in MODEL_PRICING_PER_1M.items():
        if tier_key in lowered:
            in_rate, out_rate = rates
            break
    cost = (input_tokens / 1_000_000.0) * in_rate + (output_tokens / 1_000_000.0) * out_rate
    return round(cost, 6)


@dataclass
class TokenLedger:
    by_model: dict[str, dict[str, int]]

    def __init__(self) -> None:
        self.by_model = {}

    def record(self, model_id: str, usage: dict[str, int] | None) -> None:
        if not usage:
            return
        entry = self.by_model.setdefault(model_id, {"input_tokens": 0, "output_tokens": 0})
        entry["input_tokens"] += int(usage.get("input_tokens", 0))
        entry["output_tokens"] += int(usage.get("output_tokens", 0))

    def total_cost_usd(self) -> float:
        return round(
            sum(
                estimate_cost_usd(mid, u["input_tokens"], u["output_tokens"])
                for mid, u in self.by_model.items()
            ),
            6,
        )


class GeminiClient:
    """Thin async wrapper over google-genai using Vertex AI + Google ADC (no static API keys)."""

    def __init__(self, *, project_id: str, location: str = "global"):
        self.project_id = project_id.strip()
        self.location = location.strip() or "global"
        self._client: Any = None

    def _get_client(self):
        if not self.project_id:
            raise RuntimeError("GCP_PROJECT_ID is not configured for Vertex AI ADC authentication")
        if self._client is None:
            from google import genai

            self._client = genai.Client(
                vertexai=True,
                project=self.project_id,
                location=self.location,
            )
        return self._client

    def _extract_usage(self, response: Any) -> dict[str, int]:
        meta = getattr(response, "usage_metadata", None)
        if not meta:
            return {"input_tokens": 0, "output_tokens": 0}
        return {
            "input_tokens": int(getattr(meta, "prompt_token_count", 0) or 0),
            "output_tokens": int(getattr(meta, "candidates_token_count", 0) or 0),
        }

    async def extract_pdf_chunk(
        self,
        *,
        chunk_index: int,
        page_pngs: list[bytes],
        model_id: str,
        source_role: str,
    ) -> tuple[StatementChunkOutput, dict[str, int]]:
        from google.genai import types

        prompt = (
            "You are a precision financial statement extraction engine. "
            f"Document role: {source_role}. Extract EVERY transaction row shown in these statement pages. "
            "Rules:\n"
            "1. Output exact dates as YYYY-MM-DD and exact unsigned decimal amounts.\n"
            "2. Never drop rows, never merge separate transactions, stitch multi-line narrations cleanly.\n"
            "3. Extract opening_balance, closing_balance, period_start, period_end when visible.\n"
            "4. Preserve running_balance per row when present. Extract 12-digit UPI UTR into utr_ref.\n"
            "5. Extract clean merchant name into merchant_clean and UPI remarks into upi_remark.\n"
            "6. Mark rows explicitly shown as failed with status='failed'."
        )
        parts: list[Any] = [prompt]
        for png in page_pngs:
            parts.append(types.Part.from_bytes(data=png, mime_type="image/png"))

        client = self._get_client()

        def _call():
            return client.models.generate_content(
                model=model_id,
                contents=parts,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=StatementChunkOutput,
                    temperature=0.0,
                ),
            )

        resp = await asyncio.to_thread(_call)
        parsed = StatementChunkOutput.model_validate_json(resp.text)
        return parsed, self._extract_usage(resp)

    async def map_spreadsheet_columns(
        self,
        *,
        headers: list[str],
        sample_rows: list[list[str]],
        model_id: str,
    ) -> tuple[SpreadsheetColumnMap, dict[str, int]]:
        from google.genai import types

        prompt = (
            "Map these financial statement spreadsheet columns to 0-based column indexes.\n"
            f"Headers: {json.dumps(headers)}\n"
            f"Sample rows: {json.dumps(sample_rows[:5])}"
        )
        client = self._get_client()

        def _call():
            return client.models.generate_content(
                model=model_id,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=SpreadsheetColumnMap,
                    temperature=0.0,
                ),
            )

        resp = await asyncio.to_thread(_call)
        parsed = SpreadsheetColumnMap.model_validate_json(resp.text)
        return parsed, self._extract_usage(resp)

    async def categorize_batch(
        self,
        *,
        items: list[dict],
        categories: list[str],
        model_id: str,
    ) -> tuple[CategoryBatchOutput, dict[str, int]]:
        from google.genai import types

        prompt = (
            "Categorize each financial transaction into the best matching category from the allowed list. "
            "Use merchant_clean, upi_remark, enrichment_title, direction, and amount_minor. "
            "Rules for txn_type:\n"
            "- Only use txn_type='transfer' for self-transfers between the user's own accounts "
            "or credit card bill payments.\n"
            "- Incoming credits from other individuals, salary, interest, or cashback must be "
            "txn_type='income' (or 'refund' for merchant reversals).\n"
            "- Set confidence < 0.75 if the payee is an ambiguous person name or generic checkout gateway "
            "(e.g., Razorpay Checkout) so the user can review it.\n"
            f"Allowed categories: {json.dumps(categories)}\n"
            f"Transactions: {json.dumps(items)}"
        )
        client = self._get_client()

        def _call():
            return client.models.generate_content(
                model=model_id,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=CategoryBatchOutput,
                    temperature=0.0,
                ),
            )

        resp = await asyncio.to_thread(_call)
        parsed = CategoryBatchOutput.model_validate_json(resp.text)
        return parsed, self._extract_usage(resp)

    async def generate_advisor_answer(
        self,
        *,
        question: str,
        context_summary: dict,
        model_id: str,
        tools: list[Any] | None = None,
        history: list[dict[str, str]] | None = None,
    ) -> tuple[str, dict[str, int]]:
        from google.genai import types

        system_instruction = (
            "You are Mintline, a sharp, concise personal finance analyst with direct read-only "
            "database tools over the user's private ledger. "
            "Rules:\n"
            "1. Never invent numbers or guess totals. Use your tools to inspect the actual database.\n"
            "2. If the user's currently selected dashboard window has zero transactions or the user "
            "asks a broad question (like 'where is my major spend across?' or 'biggest expenses'), "
            "ALWAYS call get_data_coverage() first and then call get_spending_summary(), "
            "get_monthly_breakdown(), search_transactions(), list_accounts(), or "
            "list_recurring_commitments() across the timeframe that actually has data!\n"
            "3. Present clear bullet points with exact INR amounts and dates. Never mention internal "
            "JSON field names like top_categories or raw tool names in prose. Avoid em dashes."
        )

        transcript = ""
        if history:
            recent = history[-8:]
            lines = [f"{m.get('role', 'user').upper()}: {m.get('text', '')}" for m in recent]
            transcript = "Recent conversation:\n" + "\n".join(lines) + "\n\n"

        prompt = (
            f"Active dashboard snapshot:\n{json.dumps(context_summary, indent=2)}\n\n"
            f"{transcript}"
            f"User Question: {question}"
        )
        client = self._get_client()

        def _call():
            cfg_kwargs: dict[str, Any] = {
                "temperature": 0.2,
                "system_instruction": system_instruction,
            }
            if tools:
                cfg_kwargs["tools"] = tools
                cfg_kwargs["automatic_function_calling"] = types.AutomaticFunctionCallingConfig(
                    maximum_remote_calls=8,
                )
            return client.models.generate_content(
                model=model_id,
                contents=prompt,
                config=types.GenerateContentConfig(**cfg_kwargs),
            )

        resp = await asyncio.to_thread(_call)
        return (resp.text or "").strip(), self._extract_usage(resp)
