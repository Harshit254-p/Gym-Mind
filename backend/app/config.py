
from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    app_name: str = "GymMind API"
    app_env: str = "development"
    api_v1_prefix: str = "/api/v1"

    # MongoDB
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_database: str = "gymmind"

    # Authentication
    jwt_secret_key: str = (
        "CHANGE_THIS_TO_A_LONG_RANDOM_SECRET_AT_LEAST_32_CHARS"
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 10080

    # Application
    cors_origins: str = "http://localhost:3000,http://localhost:5173,http://localhost:5500,http://127.0.0.1:5500,http://localhost:8000,http://127.0.0.1:8000"
    rate_limit_per_minute: int = 120
    max_upload_mb: int = 100
    upload_dir: str = "./uploads"

    # --------------------------------------------------
    # GROQ AI - Text, chat, reasoning and fitness advice
    # --------------------------------------------------

    groq_base_url: str = Field(
        default="https://api.groq.com/openai/v1",
        validation_alias=AliasChoices("GROQ_BASE_URL", "GROK_BASE_URL"),
    )
    groq_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("GROQ_API_KEY", "GROK_API_KEY"),
    )
    groq_model: str = Field(
        default="qwen/qwen3.8-27b",
        validation_alias=AliasChoices("GROQ_MODEL", "GROK_MODEL"),
    )

    # --------------------------------------------------
    # HUGGING FACE - Image and video analysis
    # --------------------------------------------------

    hf_gymmind_base_url: str = (
        "https://harshit254-gymmind-api.hf.space"
    )

    hf_gymmind_api_key: str = ""

    hf_gymmind_image_path: str = "/analyze_image"
    hf_gymmind_video_path: str = "/analyze_video"

    hf_gymmind_file_field: str = "file"
    hf_gymmind_context_field: str = "context"

    # --------------------------------------------------
    # AI JOB PROCESSING
    # --------------------------------------------------

    ai_request_timeout_seconds: int = 600
    ai_job_poll_seconds: int = 2
    ai_worker_concurrency: int = 1

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            x.strip()
            for x in self.cors_origins.split(",")
            if x.strip()
        ]

    @field_validator("jwt_secret_key")
    @classmethod
    def validate_secret(cls, value: str) -> str:
        if len(value) < 32:
            raise ValueError(
                "JWT_SECRET_KEY must contain at least 32 characters"
            )
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

Path(settings.upload_dir).mkdir(
    parents=True,
    exist_ok=True
)
