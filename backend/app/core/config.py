from functools import cached_property
from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.security import DEFAULT_INSECURE_SESSION_SECRET

# backend/app/core/config.py -> parents[3] is the repository root
_REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(_REPO_ROOT / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Mintrail"
    app_env: str = "development"
    public_base_url: str = "http://localhost:8000"
    show_public_landing: bool = True

    database_path: str = "./data/app.db"

    auth_mode: Literal["google_oauth", "local"] = "local"
    allowed_emails: str = ""
    session_secret: str = DEFAULT_INSECURE_SESSION_SECRET
    session_cookie_name: str = "mintrail_session"
    session_cookie_secure: bool = False
    session_max_age_seconds: int = 60 * 60 * 24 * 14

    google_client_id: str = ""
    google_client_secret: str = ""
    local_single_user: bool = False

    # Universal LangGraph LLM Gateway
    # auto | vertex_ai | google_genai | openai | anthropic | ollama | openai_compatible | none
    llm_provider: Literal[
        "auto",
        "vertex_ai",
        "google_genai",
        "openai",
        "anthropic",
        "ollama",
        "openai_compatible",
        "none",
    ] = "auto"
    llm_base_url: str = ""
    llm_api_key: str = ""
    google_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("GOOGLE_API_KEY", "GEMINI_API_KEY"),
    )
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    ollama_base_url: str = "http://localhost:11434"

    gcp_project_id: str = Field(
        default="",
        validation_alias=AliasChoices("GCP_PROJECT_ID", "GOOGLE_CLOUD_PROJECT"),
    )
    vertex_location: str = "global"
    gemini_model_fast: str = "gemini-4-hydrogen"
    gemini_model_vision: str = "gemini-4-argon"
    gemini_model_reconciler: str = "gemini-4-carbon"
    gemini_model_advisor: str = "gemini-4-neon"

    storage_backend: Literal["local", "gcs"] = "local"
    local_storage_dir: str = "./data/uploads"
    gcs_bucket: str = ""
    auto_purge_files: bool = False

    max_upload_bytes: int = 25 * 1024 * 1024
    max_pdf_pages: int = 200
    max_tabular_rows: int = 50_000
    rate_limit_enabled: bool = True

    web_dist_dir: str = ""

    def validate_production_security(self) -> None:
        if self.app_env.strip().lower() == "production":
            secret = (self.session_secret or "").strip()
            if not secret or secret == DEFAULT_INSECURE_SESSION_SECRET or len(secret) < 32:
                raise RuntimeError(
                    "SESSION_SECRET must be set to a strong secret (>= 32 chars) when APP_ENV=production"
                )

    @cached_property
    def allowed_email_set(self) -> set[str]:
        return {email.strip().lower() for email in self.allowed_emails.split(",") if email.strip()}

    def is_email_allowed(self, email: str) -> bool:
        normalized = email.strip().lower()
        if not normalized:
            return False
        if not self.allowed_email_set:
            return False
        return normalized in self.allowed_email_set
