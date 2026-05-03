from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    ollama_base_url: str = "http://localhost:11434"
    ollama_llm_model: str = "llava"
    ollama_embed_model: str = "nomic-embed-text"
    chroma_persist_dir: str = "./data/chroma"
    upload_dir: str = "./data/uploads"
    db_path: str = "./data/registry.db"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )


settings = Settings()
