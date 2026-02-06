from typing import Optional
from pydantic.fields import Field
from pydantic import BaseModel
from datetime import datetime


# ==========================================================================
# Feedback
# ==========================================================================
class FeedbackCreate(BaseModel):
    """
    Schema for creating new feedback.
    The frontend sends this payload to the server.
    """

    tag: str = Field(..., min_length=1, description="Question classification tags")
    helpful: bool = Field(..., description="Is the answer helpful?")
    content_snapshot: str = Field(
        ..., max_length=500, description="Snapshot bot answers (max 500 characters)"
    )
    reason: Optional[str] = Field(
        None, max_length=500, description="Reason for the feedback (max 500 characters)"
    )


# ==========================================================================
# Feedback Record
# ==========================================================================
class FeedbackRecord(BaseModel):
    """
    The full schema is saved to storage (with added timestamps).
    """

    tag: str
    helpful: bool
    content_snapshot: str
    reason: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.now)
