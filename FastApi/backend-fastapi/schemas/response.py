from type_definitions.categories import ServiceCategory
from typing import List
from typing import Optional
from pydantic.fields import Field
from pydantic.main import BaseModel


class AlternativeCategory(BaseModel):
    """
    Alternative Category Schema
    """

    category: ServiceCategory
    confidence: float


class AiResultDto(BaseModel):
    """
    Ai Result Schema
    """

    category: ServiceCategory
    confidence: float = Field(
        ...,
        ge=0,
        le=1,
    )
    reasoning: str
    alternatives: Optional[List[AlternativeCategory]] = None
