from schemas.disambigutation import Disambiguation
from prompts.disambiguation import DISAMBIGUATE_SYSTEM_PROMPT
from type_definitions.categories import get_available_topics_display
from langchain_core.prompts.chat import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.language_models.chat_models import BaseChatModel


def build_disambiguation_chain(llm: BaseChatModel):
    """
    Build chain analyze intent and correct spelling.
    """
    # Pre-inject available topics into the prompt template
    # Note: We only replace {available_topics}, keeping {language} as template var
    available_topics = get_available_topics_display()
    formatted_prompt = DISAMBIGUATE_SYSTEM_PROMPT.replace(
        "{available_topics}", available_topics
    )

    prompt = ChatPromptTemplate.from_messages(
        [
            ("system", formatted_prompt),
            MessagesPlaceholder(variable_name="chat_history"),
            ("human", "{question}"),
        ]
    )

    return prompt | llm.with_structured_output(Disambiguation)
