from enum import Enum


class IntentType(str, Enum):
    CHITCHAT = "CHITCHAT"
    AMBIGUOUS = "AMBIGUOUS"
    QUERY = "QUERY"
