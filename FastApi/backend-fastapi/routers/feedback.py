from fastapi import APIRouter
from schemas.feedback import FeedbackCreate
from services import feedback_service


router = APIRouter()


# ==========================================================================
# create feedback
# ==========================================================================
@router.post("")
async def submit_feedback(feedback: FeedbackCreate):
    """
    Submit feedback for a response from RAG.

    - **tag**: Question classification (from metadata.tag)

    - **helpful**: True = helpful, False = not helpful

    - **content_snapshot**: Answer content (max 500 characters)

    - **reason**: Reason if giving a negative review (optional)

    """

    record = feedback_service.append_feedback(feedback)

    return {"success": True, "record": record}


# ==========================================================================
# Stats
# ==========================================================================
@router.get("/stats")
async def get_feedback_stats():
    """
    Get feedback statistics by tag.

    Returns: {tag: {helpful: int, not_helpful: int, total: int}}
    """

    stats = feedback_service.get_feedback_stats()

    return {"success": True, "stats": stats}
