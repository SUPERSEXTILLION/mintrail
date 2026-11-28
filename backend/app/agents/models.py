from dataclasses import dataclass

from app.agents.gateway import (
    MODEL_PRICING_PER_1M,
    PROVIDER_DEFAULT_MODELS,
    LLMGateway,
    detect_active_provider,
    estimate_cost_usd,
    get_provider_status,
    is_provider_ready,
    parse_model_spec,
    resolve_model_tiers,
)
from app.core.config import Settings

__all__ = [
    "GeminiClient",
    "LLMGateway",
    "MODEL_PRICING_PER_1M",
    "PROVIDER_DEFAULT_MODELS",
    "TokenLedger",
    "detect_active_provider",
    "estimate_cost_usd",
    "get_provider_status",
    "is_provider_ready",
    "parse_model_spec",
    "resolve_model_tiers",
]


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


class GeminiClient(LLMGateway):
    """Backwards-compatible wrapper over LLMGateway for Vertex AI ADC callers & tests."""

    def __init__(self, *, project_id: str, location: str = "global"):
        self.project_id = project_id.strip()
        self.location = location.strip() or "global"
        self._client = None
        super().__init__(
            Settings(
                _env_file=None,
                llm_provider="vertex_ai",
                gcp_project_id=self.project_id,
                vertex_location=self.location,
            )
        )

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
