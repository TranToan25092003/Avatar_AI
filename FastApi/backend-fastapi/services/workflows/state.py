from typing import TypedDict, Dict, Annotated
from langgraph.graph.message import add_messages
from langchain_core.messages.base import BaseMessage
from schemas.disambigutation import Disambiguation
from langgraph.graph.message import add_messages
from langchain_core.messages import trim_messages

MAX_MESSAGES = 50


# ==========================================================================
# Add and trim messages
# ==========================================================================
def add_and_trim_messages(
    left: list[BaseMessage], right: list[BaseMessage]
) -> list[BaseMessage]:
    merged = add_messages(left=left, right=right)

    if len(merged) > MAX_MESSAGES:
        merged = trim_messages(
            merged,
            token_counter=len,
            max_tokens=MAX_MESSAGES,
            strategy="last",
            start_on="human",
            include_system=True,
            allow_partial=False,
        )

    return merged


# ==========================================================================
# State
# ==========================================================================
class RAGState(TypedDict):
    """
    RAG State for LangGraph v2.
    """

    question: str  # question from user
    language: str  # language
    dispersed_result: Disambiguation  # dispersed result
    classification: Dict  # classification result
    rag_response: str  # rag response
    messages: Annotated[
        list[BaseMessage], add_and_trim_messages
    ]  # chat history (auto accum)
    script_response: str  # script response
    cache_hit: bool  # True if response came from cache
    is_rag_response: bool
    rag_tag: str
    audio_data: str | None
