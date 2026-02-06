from typing import Optional
from pydantic.main import BaseModel


class EmbeddingResponse(BaseModel):
    """
    Embedding Response Schema
    """

    success: bool
    embedding: list[float]
    message: Optional[str] = None
