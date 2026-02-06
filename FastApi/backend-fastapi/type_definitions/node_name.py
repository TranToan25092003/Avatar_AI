# %%
from enum import Enum


class NodeName(str, Enum):
    CLASSIFY = "classify"
    RAG_SEARCH = "rag_search"
    CLARIFY_QUESTION = "clarify_question"
    GENERAL_CHAT = "general_chat"
    DISAMBIGUATE = "disambiguate"
    TAG_SEARCH = "tag_search"
    SCRIPT_NODE = "script_node"
    LOW_CONFIDENCE = "low_confidence"
