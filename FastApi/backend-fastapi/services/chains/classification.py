from type_definitions.categories import ServiceCategory
from langchain_core.prompts.chat import ChatPromptTemplate
from prompts.classification import CLASSIFY_USER_PROMPT
from prompts.classification import CLASSIFY_SYSTEM_PROMPT
from langchain_core.language_models.chat_models import BaseChatModel

AI_RESULT_SCHEMA = {
    "type": "object",
    "properties": {
        "category": {"enum": [c.value for c in ServiceCategory]},
        "confidence": {"type": "number"},
        "reasoning": {"type": "string"},
    },
    "required": ["category", "confidence", "reasoning"],
}


def build_classify_chain(llm: BaseChatModel):
    """
    Build chain analyze intent and correct spelling.
    """

    prompt = ChatPromptTemplate.from_messages(
        [
            (
                "system",
                CLASSIFY_SYSTEM_PROMPT,
            ),
            ("user", CLASSIFY_USER_PROMPT),
        ]
    )

    return prompt | llm.with_structured_output(AI_RESULT_SCHEMA, method="json_mode")
