import json
from pathlib import Path
from datetime import datetime
from schemas.feedback import FeedbackCreate

FEEDBACK_LOG_PATH = Path("data/feedback_log.jsonl")


def ensure_data_dir():
    """
    Ensure the data/ directory exists.
    Create it if it doesn't exist.
    """
    FEEDBACK_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)


# ==========================================================================
# Append feedback
# ==========================================================================
def append_feedback(feedback: FeedbackCreate):
    """

    Add a feedback record to the JSONL file.

    Args:

    feedback: FeedbackCreate schema from the API.

    Returns:

    dict: Saved record (including timestamp).

    """

    ensure_data_dir()

    record = {
        "tag": feedback.tag,
        "helpful": feedback.helpful,
        "content_snapshot": feedback.content_snapshot,
        "reason": feedback.reason,
        "timestamp": datetime.now().isoformat(),
    }

    # Append vào file (mỗi record 1 dòng)
    with open(FEEDBACK_LOG_PATH, "a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")
    print(f"📝 Feedback saved: tag={feedback.tag}, helpful={feedback.helpful}")
    return record


# ==========================================================================
# Get feedback stats
# ==========================================================================
def get_feedback_stats() -> dict:
    """

    Read JSONL file and calculate statistics by tag.

    Returns:

    dict: {tag: {helpful: int, not_helpful: int, total: int}}

    """

    ensure_data_dir()

    if not FEEDBACK_LOG_PATH.exists():
        return {}

    stats = {}
    with open(FEEDBACK_LOG_PATH, "r", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                try:
                    record = json.loads(line)
                    tag = record.get("tag", "unknown")

                    if tag not in stats:
                        stats[tag] = {"helpful": 0, "not_helpful": 0, "total": 0}

                    stats[tag]["total"] += 1
                    if record.get("helpful"):
                        stats[tag]["helpful"] += 1
                    else:
                        stats[tag]["not_helpful"] += 1
                except json.JSONDecodeError:
                    continue

    return stats
