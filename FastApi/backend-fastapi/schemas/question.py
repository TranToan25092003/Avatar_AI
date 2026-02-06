from pydantic.fields import Field
from pydantic import BaseModel


class QuestionRequest(BaseModel):
    """
    Question Request Schema
    """

    question: str = Field(..., description="Question", min_length=1)
