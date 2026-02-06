from prompts.system import SCRIPT_EDITOR_PROMPT_GG
from langchain_core.prompts.chat import ChatPromptTemplate
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.runnables import RunnableLambda


def strip_markdown(ai_message):
    """
    Bỏ dòng đầu nếu là ```xml, bỏ dòng cuối nếu là ```.
    """
    lines = ai_message.content.strip().split("\n")

    if lines and lines[0].startswith("```"):
        lines = lines[1:]

    if lines and lines[-1].strip() == "```":
        lines = lines[:-1]

    return "\n".join(lines)


def build_script_chain(llm: BaseChatModel):
    """
    Build chain analyze intent and correct spelling.
    """

    prompt = ChatPromptTemplate.from_messages(
        [
            ("system", SCRIPT_EDITOR_PROMPT_GG),
            ("human", "{input}"),
        ]
    )
    return prompt | llm | RunnableLambda(strip_markdown)
