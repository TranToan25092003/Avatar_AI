from dotenv.main import load_dotenv
from pydantic_settings import BaseSettings
import os

load_dotenv()

from typing import Literal

google_creds = os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
if google_creds:
    os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = google_creds


class Settings(BaseSettings):
    """
    Settings for the application
    """

    # LLM Provider: "deepseek" or "gemini"
    LLM_PROVIDER: Literal["deepseek", "gemini"] = "gemini"

    # API Keys
    DEEPSEEK_API_KEY: str = ""
    GOOGLE_API_KEY: str = ""

    # Pinecone settings
    PINECONE_API_KEY: str = ""
    PINECONE_INDEX_NAME: str = ""

    # LangSmith settings (optional)
    LANGSMITH_API_KEY: str = ""

    PORT: int = 8000

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


settings = Settings()
