from typing import List
from pydantic.fields import Field
from type_definitions.intent_type import IntentType
from pydantic.main import BaseModel


# schema return by disambiguation
class Disambiguation(BaseModel):
    intent_type: IntentType = Field(description="Intent: CHITCHAT, AMBIGUOUS, QUERY")

    refined_query: str = Field(
        description="The question has been corrected for spelling/grammar errors (if it's a QUERY)."
    )

    reasoning: str = Field(description="Reasoning for the disambiguation result.")

    user_response: str = Field(
        description="A polite response to the user in the target language. If AMBIGUOUS, ask for clarification. If CHITCHAT, reply naturally."
    )
