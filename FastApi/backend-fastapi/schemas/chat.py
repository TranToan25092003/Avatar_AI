from typing import Optional
from pydantic.fields import Field
from pydantic.main import BaseModel
from enum import Enum


class Language(str, Enum):

    VI = "vi"
    EN = "en"
    ZH = "zh"
    JA = "ja"
    KO = "ko"
    PT = "pt"


class ChatRequest(BaseModel):
    """
    Chat Request Schema
    """

    input: str = Field(..., min_length=1, description="Input")
    interruptedContext: Optional[str] = None
    language: Optional[Language] = None
    sessionId: Optional[str] = Field(
        default="default", description="Session ID for memory"
    )


class ResponseMetadata(BaseModel):
    """Metadata cho feedback system"""

    node_source: str
    tag: str


class ChatResponse(BaseModel):
    """
    Chat Response Schema
    """

    outputForHuman: str
    outputScripting: str
    audioData: Optional[str] = None
    metadata: Optional[ResponseMetadata] = None
