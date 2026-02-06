from langchain_core.runnables.history import RunnableWithMessageHistory
from langchain_core.prompts.chat import MessagesPlaceholder
from prompts.system import SYSTEM_PROMPT
from langchain_core.prompts.chat import ChatPromptTemplate
from langchain_core.language_models.chat_models import BaseChatModel


def build_chat_chain(llm: BaseChatModel, get_history_func):
    """
    Build a chat chain with memory.

    Args:
        llm: The language model to use for the chat.
        get_history_func: Callback function to retrieve history by session_id.
    """

    prompt = ChatPromptTemplate.from_messages(
        [
            ("system", SYSTEM_PROMPT),
            MessagesPlaceholder(variable_name="history"),
            ("human", "{input}"),
        ]
    )

    chain = prompt | llm

    return RunnableWithMessageHistory(
        chain,
        get_history_func,
        input_messages_key="input",
        history_messages_key="history",
    )
