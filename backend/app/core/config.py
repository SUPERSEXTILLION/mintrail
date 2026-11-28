from functools import cached_property
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Kosh"
    app_env: str = "development"
    public_base_url: str = "http://localhost:8000"
    show_public_landing: bool = True

    database_path: str = "./data/app.db"

    auth_mode: Literal["google_oauth", "local"] = "local"
    allowed_emails: str = ""
    session_secret: str = "dev-insecure-session-secret-change-in-production"
    session_cookie_name: str = "kosh_session"
    session_cookie_secure: bool = False
    session_max_age_seconds: int = 60 * 60 * 24 * 14

    google_client_id: str = ""
    google_client_secret: str = ""
    local_single_user: bool = False

    gcp_project_id: str = ""
    vertex_location: str = "global"
    gemini_model_fast: str = "gemini-4-hydrogen"
    gemini_model_vision: str = "gemini-4-argon"
    gemini_model_reconciler: str = "gemini-4-carbon"
    gemini_model_advisor: str = "gemini-4-neon"

    storage_backend: Literal["local", "gcs"] = "local"
    local_storage_dir: str = "./data/uploads"
    gcs_bucket: str = ""
    auto_purge_files: bool = False

    web_dist_dir: str = ""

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
