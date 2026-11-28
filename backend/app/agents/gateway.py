import asyncio
import base64
import json
import logging
import re
from collections.abc import Callable
from typing import Any, TypeVar

from langchain.chat_models import init_chat_model
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import StructuredTool
from pydantic import BaseModel

from app.agents.schemas import CategoryBatchOutput, SpreadsheetColumnMap, StatementChunkOutput
from app.core.config import Settings

logger = logging.getLogger("mintrail.gateway")

SchemaT = TypeVar("SchemaT", bound=BaseModel)

# Approximate USD cost per 1M tokens (input, output) for local telemetry estimation
MODEL_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    # Google Gemini 4 & 2.5 families
    "hydrogen": (0.10, 0.40),
    "argon": (0.35, 1.40),
    "neon": (1.25, 5.00),
    "carbon": (2.50, 10.00),
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.5-pro": (1.25, 10.00),
    # OpenAI
    "gpt-4o-mini": (0.15, 0.60),
    "gpt-4.1-mini": (0.40, 1.60),
    "gpt-4o": (2.50, 10.00),
    "gpt-4.1": (2.00, 8.00),
    "gpt-5": (1.25, 10.00),
    # Anthropic Claude
    "claude-haiku": (0.80, 4.00),
    "claude-sonnet": (3.00, 15.00),
    "claude-opus": (15.00, 75.00),
    # Local / zero-cost models
    "ollama:": (0.0, 0.0),
    "lmstudio:": (0.0, 0.0),
    "vllm:": (0.0, 0.0),
    "none": (0.0, 0.0),
}

PROVIDER_DEFAULT_MODELS: dict[str, dict[str, str]] = {
    "vertex_ai": {
        "fast": "vertex_ai:gemini-4-hydrogen",
        "vision": "vertex_ai:gemini-4-argon",
        "reconciler": "vertex_ai:gemini-4-carbon",
        "advisor": "vertex_ai:gemini-4-neon",
    },
    "google_genai": {
        "fast": "google_genai:gemini-2.5-flash",
        "vision": "google_genai:gemini-2.5-flash",
        "reconciler": "google_genai:gemini-2.5-pro",
        "advisor": "google_genai:gemini-2.5-pro",
    },
    "openai": {
        "fast": "openai:gpt-4o-mini",
        "vision": "openai:gpt-4o",
        "reconciler": "openai:gpt-4o",
        "advisor": "openai:gpt-4o",
    },
    "anthropic": {
        "fast": "anthropic:claude-haiku-4-5",
        "vision": "anthropic:claude-sonnet-4-5",
        "reconciler": "anthropic:claude-sonnet-4-5",
        "advisor": "anthropic:claude-sonnet-4-5",
    },
    "ollama": {
        "fast": "ollama:qwen3:8b",
        "vision": "ollama:qwen2.5vl:7b",
        "reconciler": "ollama:qwen3:8b",
        "advisor": "ollama:qwen3:8b",
    },
    "openai_compatible": {
        "fast": "openai_compatible:gpt-4o-mini",
        "vision": "openai_compatible:gpt-4o",
        "reconciler": "openai_compatible:gpt-4o",
        "advisor": "openai_compatible:gpt-4o",
    },
    "none": {
        "fast": "none",
        "vision": "none",
        "reconciler": "none",
        "advisor": "none",
    },
}

_PROVIDER_ALIASES: dict[str, str] = {
    "vertex": "vertex_ai",
    "vertex_ai": "vertex_ai",
    "google_vertexai": "vertex_ai",
    "google_genai": "google_genai",
    "gemini": "google_genai",
    "google": "google_genai",
    "openai": "openai",
    "anthropic": "anthropic",
    "claude": "anthropic",
    "ollama": "ollama",
    "openai_compatible": "openai_compatible",
    "openrouter": "openrouter",
    "lmstudio": "lmstudio",
    "vllm": "vllm",
    "litellm": "litellm",
    "groq": "groq",
    "deepseek": "deepseek",
    "none": "none",
    "offline": "none",
}

_DEFAULT_COMPAT_URLS: dict[str, str] = {
    "openrouter": "https://openrouter.ai/api/v1",
    "lmstudio": "http://localhost:1234/v1",
    "vllm": "http://localhost:8001/v1",
    "litellm": "http://localhost:4000/v1",
    "groq": "https://api.groq.com/openai/v1",
    "deepseek": "https://api.deepseek.com/v1",
}

_JSON_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE | re.DOTALL)


def estimate_cost_usd(model_id: str, input_tokens: int, output_tokens: int) -> float:
    lowered = (model_id or "").lower()
    in_rate, out_rate = (0.35, 1.40)
    for tier_key, rates in MODEL_PRICING_PER_1M.items():
        if tier_key in lowered:
            in_rate, out_rate = rates
            break
    cost = (input_tokens / 1_000_000.0) * in_rate + (output_tokens / 1_000_000.0) * out_rate
    return round(cost, 6)


def detect_active_provider(settings: Settings, overrides: dict | None = None) -> str:
    ov = overrides or {}
    explicit = str(ov.get("provider") or "").strip().lower()
    if explicit and explicit != "auto":
        return _PROVIDER_ALIASES.get(explicit, explicit)

    cfg_provider = (settings.llm_provider or "auto").strip().lower()
    if cfg_provider != "auto":
        return _PROVIDER_ALIASES.get(cfg_provider, cfg_provider)

    # Auto-detect highest-priority configured provider
    if settings.gcp_project_id.strip():
        return "vertex_ai"
    if settings.google_api_key.strip():
        return "google_genai"
    if settings.openai_api_key.strip():
        return "openai"
    if settings.anthropic_api_key.strip():
        return "anthropic"
    if settings.llm_base_url.strip():
        return "openai_compatible"
    return "none"


def parse_model_spec(spec: str, default_provider: str = "vertex_ai") -> tuple[str, str]:
    """Parse 'provider:model_name' (splitting only on first colon so Ollama tags stay intact)."""
    raw = (spec or "").strip()
    if not raw or raw.lower() in {"none", "offline"}:
        return "none", ""
    if ":" in raw:
        prefix, rest = raw.split(":", 1)
        normalized = _PROVIDER_ALIASES.get(prefix.strip().lower())
        if normalized is not None:
            return normalized, rest.strip()
    return _PROVIDER_ALIASES.get(default_provider.lower(), default_provider.lower()), raw


def is_provider_ready(provider: str, settings: Settings, overrides: dict | None = None) -> bool:
    ov = overrides or {}
    norm = _PROVIDER_ALIASES.get(provider.lower(), provider.lower())
    if norm == "none":
        return False
    if norm == "vertex_ai":
        return bool(settings.gcp_project_id.strip())
    if norm == "google_genai":
        return bool(settings.google_api_key.strip())
    if norm == "openai":
        return bool(settings.openai_api_key.strip())
    if norm == "anthropic":
        return bool(settings.anthropic_api_key.strip())
    if norm == "ollama":
        base = str(ov.get("base_url") or settings.ollama_base_url or "").strip()
        return bool(base)
    if norm in {"openai_compatible", "openrouter", "lmstudio", "vllm", "litellm", "groq", "deepseek"}:
        base = str(ov.get("base_url") or settings.llm_base_url or _DEFAULT_COMPAT_URLS.get(norm, "")).strip()
        return bool(base)
    return False


def resolve_model_tiers(settings: Settings, overrides: dict | None = None) -> dict[str, str]:
    ov = overrides or {}
    active = detect_active_provider(settings, ov)
    defaults = PROVIDER_DEFAULT_MODELS.get(active, PROVIDER_DEFAULT_MODELS["vertex_ai"])

    if active == "vertex_ai":
        base_defaults = {
            "fast": settings.gemini_model_fast,
            "vision": settings.gemini_model_vision,
            "reconciler": settings.gemini_model_reconciler,
            "advisor": settings.gemini_model_advisor,
        }
    else:
        base_defaults = dict(defaults)

    return {
        "fast": str(ov.get("fast") or base_defaults["fast"]),
        "vision": str(ov.get("vision") or base_defaults["vision"]),
        "reconciler": str(ov.get("reconciler") or base_defaults["reconciler"]),
        "advisor": str(ov.get("advisor") or base_defaults["advisor"]),
    }


def get_provider_status(settings: Settings, overrides: dict | None = None) -> dict[str, Any]:
    ov = overrides or {}
    active = detect_active_provider(settings, ov)
    selected_provider = str(ov.get("provider") or settings.llm_provider or "auto").strip().lower()
    base_url = str(
        ov.get("base_url")
        or (settings.ollama_base_url if active == "ollama" else settings.llm_base_url)
        or ""
    ).strip()
    providers = {
        "vertex_ai": is_provider_ready("vertex_ai", settings, ov),
        "google_genai": is_provider_ready("google_genai", settings, ov),
        "openai": is_provider_ready("openai", settings, ov),
        "anthropic": is_provider_ready("anthropic", settings, ov),
        "ollama": is_provider_ready("ollama", settings, ov),
        "openai_compatible": is_provider_ready("openai_compatible", settings, ov),
    }
    return {
        "selected_provider": selected_provider,
        "active_provider": active,
        "ai_configured": is_provider_ready(active, settings, ov),
        "base_url": base_url,
        "providers": providers,
        "provider_presets": PROVIDER_DEFAULT_MODELS,
    }


def _extract_lc_usage(msg: Any) -> dict[str, int]:
    meta = getattr(msg, "usage_metadata", None)
    if isinstance(meta, dict):
        return {
            "input_tokens": int(meta.get("input_tokens", 0) or 0),
            "output_tokens": int(meta.get("output_tokens", 0) or 0),
        }
    return {"input_tokens": 0, "output_tokens": 0}


def _extract_text_from_chunk(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and item.get("type") == "text":
                parts.append(str(item.get("text") or ""))
        return "".join(parts)
    return ""


class LLMGateway:
    """Universal LangGraph LLM Gateway built on LangChain init_chat_model.

    Supports Vertex AI (Google ADC), Google AI Studio, OpenAI, Anthropic Claude,
    local Ollama models, and any OpenAI-compatible server (LM Studio, vLLM,
    OpenRouter, LiteLLM Proxy, Groq, DeepSeek) via a single provider:model interface.
    """

    def __init__(self, settings: Settings, *, overrides: dict | None = None):
        self.settings = settings
        self.overrides = overrides or {}
        self.active_provider = detect_active_provider(settings, self.overrides)
        self._model_cache: dict[tuple[str, float], BaseChatModel] = {}

    @property
    def is_available(self) -> bool:
        return is_provider_ready(self.active_provider, self.settings, self.overrides)

    def can_run_model(self, model_spec: str) -> bool:
        provider, model_name = parse_model_spec(model_spec, self.active_provider)
        if provider == "none" or not model_name:
            return False
        return is_provider_ready(provider, self.settings, self.overrides)

    def build_chat_model(self, model_spec: str, *, temperature: float = 0.0) -> BaseChatModel:
        cache_key = (model_spec, round(temperature, 2))
        if cache_key in self._model_cache:
            return self._model_cache[cache_key]

        provider, model_name = parse_model_spec(model_spec, self.active_provider)
        if provider == "none" or not model_name:
            raise RuntimeError(
                "No AI provider is configured. Set Vertex AI (GCP_PROJECT_ID), "
                "GOOGLE_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, LLM_BASE_URL, "
                "or select Ollama in Settings."
            )

        ov_base = str(self.overrides.get("base_url") or "").strip()

        if provider == "vertex_ai":
            if not self.settings.gcp_project_id.strip():
                raise RuntimeError("GCP_PROJECT_ID is not configured for Vertex AI ADC authentication")
            llm = init_chat_model(
                model_name,
                model_provider="google_genai",
                vertexai=True,
                project=self.settings.gcp_project_id.strip(),
                location=self.settings.vertex_location.strip() or "global",
                temperature=temperature,
            )
        elif provider == "google_genai":
            if not self.settings.google_api_key.strip():
                raise RuntimeError("GOOGLE_API_KEY (or GEMINI_API_KEY) is not configured")
            llm = init_chat_model(
                model_name,
                model_provider="google_genai",
                api_key=self.settings.google_api_key.strip(),
                temperature=temperature,
            )
        elif provider == "openai":
            if not self.settings.openai_api_key.strip():
                raise RuntimeError("OPENAI_API_KEY is not configured")
            llm = init_chat_model(
                model_name,
                model_provider="openai",
                api_key=self.settings.openai_api_key.strip(),
                temperature=temperature,
            )
        elif provider == "anthropic":
            if not self.settings.anthropic_api_key.strip():
                raise RuntimeError("ANTHROPIC_API_KEY is not configured")
            llm = init_chat_model(
                model_name,
                model_provider="anthropic",
                api_key=self.settings.anthropic_api_key.strip(),
                temperature=temperature,
            )
        elif provider == "ollama":
            base_url = ov_base or self.settings.ollama_base_url.strip() or "http://localhost:11434"
            llm = init_chat_model(
                model_name,
                model_provider="ollama",
                base_url=base_url,
                temperature=temperature,
            )
        elif provider in {
            "openai_compatible",
            "openrouter",
            "lmstudio",
            "vllm",
            "litellm",
            "groq",
            "deepseek",
        }:
            base_url = (
                ov_base
                or self.settings.llm_base_url.strip()
                or _DEFAULT_COMPAT_URLS.get(provider, "")
            )
            if not base_url:
                raise RuntimeError(f"LLM_BASE_URL is required for provider '{provider}'")
            api_key = (
                self.settings.llm_api_key.strip()
                or self.settings.openai_api_key.strip()
                or "not-required"
            )
            llm = init_chat_model(
                model_name,
                model_provider="openai",
                base_url=base_url,
                api_key=api_key,
                temperature=temperature,
            )
        else:
            # Pass through any other LangChain init_chat_model provider string directly
            llm = init_chat_model(model_name, model_provider=provider, temperature=temperature)

        self._model_cache[cache_key] = llm
        return llm

    async def _invoke_structured(
        self,
        *,
        model_id: str,
        messages: list[Any],
        schema_cls: type[SchemaT],
    ) -> tuple[SchemaT, dict[str, int]]:
        llm = self.build_chat_model(model_id, temperature=0.0)
        try:
            structured = llm.with_structured_output(schema_cls, include_raw=True)
            result = await structured.ainvoke(messages)
            if isinstance(result, dict) and result.get("parsed") is not None:
                return result["parsed"], _extract_lc_usage(result.get("raw"))
            if isinstance(result, schema_cls):
                return result, {"input_tokens": 0, "output_tokens": 0}
        except Exception as exc:
            logger.warning(
                "Structured output mode failed for %s (%s); falling back to JSON prompt",
                model_id,
                exc,
            )

        # Resilient JSON fallback for local Ollama or OpenAI-compatible models without native schema mode
        schema_hint = json.dumps(schema_cls.model_json_schema())
        fallback_msgs = [
            *messages,
            SystemMessage(
                content=(
                    "Return ONLY a single valid JSON object matching this JSON Schema. "
                    f"No markdown fences, no commentary.\nSchema: {schema_hint}"
                )
            ),
        ]
        raw_msg = await llm.ainvoke(fallback_msgs)
        raw_text = _extract_text_from_chunk(getattr(raw_msg, "content", "")).strip()
        cleaned = _JSON_FENCE_RE.sub("", raw_text).strip()
        parsed = schema_cls.model_validate_json(cleaned)
        return parsed, _extract_lc_usage(raw_msg)

    async def extract_pdf_chunk(
        self,
        *,
        chunk_index: int,
        page_pngs: list[bytes],
        model_id: str,
        source_role: str,
    ) -> tuple[StatementChunkOutput, dict[str, int]]:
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
        content_blocks: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
        for png in page_pngs:
            content_blocks.append(
                {
                    "type": "image",
                    "base64": base64.b64encode(png).decode("ascii"),
                    "mime_type": "image/png",
                }
            )
        return await self._invoke_structured(
            model_id=model_id,
            messages=[HumanMessage(content=content_blocks)],
            schema_cls=StatementChunkOutput,
        )

    async def extract_text_statement(
        self,
        *,
        text_content: str,
        model_id: str,
        source_role: str,
    ) -> tuple[StatementChunkOutput, dict[str, int]]:
        prompt = (
            "You are a precision financial statement extraction engine. "
            f"Document role: {source_role}. Extract EVERY transaction row from this plain-text statement.\n"
            "Output exact dates as YYYY-MM-DD and exact unsigned decimal amounts. "
            "Extract opening_balance, closing_balance, period_start, period_end, utr_ref, "
            "merchant_clean, and upi_remark when present.\n\n"
            f"Statement text:\n{text_content[:40000]}"
        )
        return await self._invoke_structured(
            model_id=model_id,
            messages=[HumanMessage(content=prompt)],
            schema_cls=StatementChunkOutput,
        )

    async def map_spreadsheet_columns(
        self,
        *,
        headers: list[str],
        sample_rows: list[list[str]],
        model_id: str,
    ) -> tuple[SpreadsheetColumnMap, dict[str, int]]:
        prompt = (
            "Map these financial statement spreadsheet columns to 0-based column indexes.\n"
            f"Headers: {json.dumps(headers)}\n"
            f"Sample rows: {json.dumps(sample_rows[:5])}"
        )
        return await self._invoke_structured(
            model_id=model_id,
            messages=[HumanMessage(content=prompt)],
            schema_cls=SpreadsheetColumnMap,
        )

    async def categorize_batch(
        self,
        *,
        items: list[dict],
        categories: list[str],
        model_id: str,
    ) -> tuple[CategoryBatchOutput, dict[str, int]]:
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
        return await self._invoke_structured(
            model_id=model_id,
            messages=[HumanMessage(content=prompt)],
            schema_cls=CategoryBatchOutput,
        )

    async def stream_advisor_answer(
        self,
        *,
        question: str,
        context_summary: dict,
        model_id: str,
        tools: list[Any] | None = None,
        history: list[dict[str, str]] | None = None,
        on_token: Callable[[str], None] | None = None,
    ) -> tuple[str, dict[str, int]]:
        """Run a provider-agnostic LangGraph ReAct tool-calling loop with real token streaming."""
        system_instruction = (
            "You are Mintrail, a sharp, concise personal finance analyst with direct read-only "
            "database tools over the user's private ledger. "
            "Rules:\n"
            "1. Never invent numbers or guess totals. Use your tools to inspect the actual database.\n"
            "2. If the user's currently selected dashboard window has zero transactions or the user "
            "asks a broad question (like 'where is my major spend across?' or 'biggest expenses'), "
            "ALWAYS call get_data_coverage() first and then call get_spending_summary(), "
            "get_monthly_breakdown(), search_transactions(), list_accounts(), or "
            "list_recurring_commitments() across the timeframe that actually has data!\n"
            "3. Present clear bullet points with exact amounts and dates. Never mention internal "
            "JSON field names like top_categories or raw tool names in prose. Avoid em dashes."
        )

        messages: list[Any] = [SystemMessage(content=system_instruction)]
        if history:
            for turn in history[-8:]:
                role = (turn.get("role") or "user").lower()
                text = str(turn.get("text") or "")
                if not text:
                    continue
                if role == "assistant":
                    messages.append(AIMessage(content=text))
                else:
                    messages.append(HumanMessage(content=text))

        user_prompt = (
            f"Active dashboard snapshot:\n{json.dumps(context_summary, indent=2)}\n\n"
            f"User Question: {question}"
        )
        messages.append(HumanMessage(content=user_prompt))

        llm = self.build_chat_model(model_id, temperature=0.2)
        tool_map: dict[str, StructuredTool] = {}
        bound_llm: Any = llm

        if tools:
            lc_tools = [
                t if isinstance(t, StructuredTool) else StructuredTool.from_function(t) for t in tools
            ]
            tool_map = {t.name: t for t in lc_tools}
            try:
                bound_llm = llm.bind_tools(lc_tools)
            except NotImplementedError:
                logger.warning("Model %s does not support tool binding; running without tools", model_id)
                bound_llm = llm
                tool_map = {}

        total_in = 0
        total_out = 0
        final_parts: list[str] = []

        for _round in range(8):
            aggregated: AIMessageChunk | None = None
            round_text_parts: list[str] = []

            try:
                async for chunk in bound_llm.astream(messages):
                    aggregated = chunk if aggregated is None else aggregated + chunk
                    delta = _extract_text_from_chunk(getattr(chunk, "content", ""))
                    if delta:
                        round_text_parts.append(delta)
                        if on_token is not None:
                            on_token(delta)
            except Exception as exc:
                # Some local Ollama models reject tools on first request; gracefully retry once without tools
                if tool_map and "does not support tools" in str(exc).lower():
                    logger.warning("Model %s rejected tools; retrying without tool calls", model_id)
                    tool_map = {}
                    bound_llm = llm
                    continue
                raise

            if aggregated is None:
                break

            usage = _extract_lc_usage(aggregated)
            total_in += usage["input_tokens"]
            total_out += usage["output_tokens"]

            tool_calls = getattr(aggregated, "tool_calls", None) or []
            messages.append(
                AIMessage(
                    content="".join(round_text_parts),
                    tool_calls=tool_calls,
                )
            )

            if not tool_calls:
                final_parts = round_text_parts
                break

            for tc in tool_calls:
                t_name = tc.get("name", "")
                t_args = tc.get("args") or {}
                t_id = tc.get("id") or f"call_{t_name}"
                tool_obj = tool_map.get(t_name)
                if tool_obj is None:
                    result_str = json.dumps({"error": f"Unknown tool: {t_name}"})
                else:
                    try:
                        res = await asyncio.to_thread(tool_obj.invoke, t_args)
                        result_str = json.dumps(res, ensure_ascii=False, default=str)
                    except Exception as tool_exc:
                        result_str = json.dumps({"error": str(tool_exc)})
                messages.append(ToolMessage(content=result_str, tool_call_id=t_id, name=t_name))

        return "".join(final_parts).strip(), {"input_tokens": total_in, "output_tokens": total_out}

    async def generate_advisor_answer(
        self,
        *,
        question: str,
        context_summary: dict,
        model_id: str,
        tools: list[Any] | None = None,
        history: list[dict[str, str]] | None = None,
    ) -> tuple[str, dict[str, int]]:
        return await self.stream_advisor_answer(
            question=question,
            context_summary=context_summary,
            model_id=model_id,
            tools=tools,
            history=history,
            on_token=None,
        )
