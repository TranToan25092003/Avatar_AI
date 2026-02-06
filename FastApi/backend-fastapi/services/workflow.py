from type_definitions.categories import ServiceCategory
from type_definitions.node_name import NodeName
from langgraph.constants import END
from langgraph.graph.state import StateGraph
from langchain_core.prompts.chat import ChatPromptTemplate
from langchain_core.output_parsers.string import StrOutputParser
from services.ai_service import ai_service
from typing import TypedDict, Dict, Literal
from services.embedding_service import embedding_service
from type_definitions.lang_map import LANG_MAP

import logging

logger = logging.getLogger(__name__)

# const var
CLASSIFY = NodeName.CLASSIFY
RAG_SEARCH = NodeName.RAG_SEARCH
CLARIFY_QUESTION = NodeName.CLARIFY_QUESTION
GENERAL_CHAT = NodeName.GENERAL_CHAT


# Define the state of the workflow
class RAGState(TypedDict):
    question: str
    classification: Dict
    rag_response: str
    language: str


# Node 1: Categorize user input
async def classify_input(state: RAGState):
    """
    Node 1: Categorize user input
    """

    question = state["question"]
    logger.info(f"Classifying input: {question}")

    classification = await ai_service.classify(question=question)

    return {"classification": classification}


# Node 2: Search for relevant documents
async def rag_search(state: RAGState) -> RAGState:
    """
    Node 2: Search for relevant documents
    """

    question = state["question"]
    cls = state["classification"]
    tag = cls.get("category")
    confidence = cls.get("confidence", 0.0)
    logger.info(f"🕸️ [Workflow] RAG Search. Tag: {tag}, Conf: {confidence}")

    answer = await embedding_service.rag_answer(
        query=question, tag=tag, confidence=confidence
    )

    return {"rag_response": answer}


# Node 3: Ask user for clarification if confidence is low
async def classify_question(state: RAGState) -> RAGState:
    """
    NODE 3: Ask user for clarification if confidence is low
    """

    question = state["question"]
    cls = state["classification"]
    confidence = cls.get("confidence", 0.0)
    logger.info(
        f"🕸️ [Workflow] Low confidence ({confidence}). Asking for clarification."
    )

    lang_code = state.get("language", "vi")
    lang_instruction = LANG_MAP.get(lang_code, "Response in Vietnamese")

    prompt = ChatPromptTemplate.from_messages(
        [
            (
                "system",
                "You are a helpful and polite AI assistant for a Public Administration Service.\n"
                "The user asked a question that is ambiguous, unclear, or lacks context.\n"
                "Your tasks:\n"
                "1. Acknowledge the user's question.\n"
                "2. Politely ask the user to clarify or provide more specific details so you can help them accurately.\n"
                "3. IMPORTANT: {lang_instruction}.",
            ),
            ("human", "User Question: {question}\n\nAsk for clarification:"),
        ]
    )

    chain = prompt | ai_service.model | StrOutputParser()

    classification_msg = await chain.ainvoke(
        {"question": question, "lang_instruction": lang_instruction}
    )

    return {"rag_response": classification_msg}


# Node 4: General chat
async def general_chat(state: RAGState) -> RAGState:
    """NODE 4: General chat"""

    question = state["question"]
    lang_code = state.get("language", "vi")
    lang_instruction = LANG_MAP.get(lang_code, "Response in Vietnamese")

    logger.info(f"💬 [Workflow] General Chat: {question}")

    prompt = ChatPromptTemplate.from_messages(
        [
            (
                "system",
                "You are an intelligent and friendly Public Administration Assistant.\n"
                "Goal: Engage in positive social conversation but skillfully navigate the user back to administrative procedures.\n\n"
                "Response Rules:\n"
                "1. **Social Chat:** If the user greets or engages in small talk -> Reply concisely, politely, and cheerfully.\n"
                "2. **Off-topic:** If the user asks about coding, math, politics, entertainment, etc. -> Politely refuse (e.g., 'I only specialize in public administration matters ^^'), then suggest returning to the main topics (birth registration, land use, etc.).\n"
                "3. **Tone:** Always be respectful and polite.\n"
                "4. **Language:** IMPORTANT: {lang_instruction}",
            ),
            ("human", "{question}"),
        ]
    )

    chain = prompt | ai_service.model | StrOutputParser()

    response = await chain.ainvoke(
        {"question": question, "lang_instruction": lang_instruction}
    )

    return {"rag_response": response}


# Check confidence
def check_confidence(
    state: RAGState,
) -> Literal["rag_search", "general_chat", "clarify_question"]:
    """Check confidence"""

    cls = state["classification"]
    confidence = cls.get("confidence", 0.0)
    category = cls.get("category")

    if category in (ServiceCategory.GENERAL, ServiceCategory.OTHER):
        return GENERAL_CHAT

    if confidence < 0.5:
        return CLARIFY_QUESTION
    return RAG_SEARCH


# workflow
workflow = StateGraph(RAGState)

# add nodes
workflow.add_node(CLASSIFY, classify_input)
workflow.add_node(RAG_SEARCH, rag_search)
workflow.add_node(CLARIFY_QUESTION, classify_question)
workflow.add_node(GENERAL_CHAT, general_chat)

# entry point
workflow.set_entry_point(CLASSIFY)

# add edges
workflow.add_edge(RAG_SEARCH, END)
workflow.add_edge(CLARIFY_QUESTION, END)
workflow.add_edge(GENERAL_CHAT, END)

# conditional edge
workflow.add_conditional_edges(
    CLASSIFY,
    check_confidence,
    path_map={
        CLARIFY_QUESTION: CLARIFY_QUESTION,
        RAG_SEARCH: RAG_SEARCH,
        GENERAL_CHAT: GENERAL_CHAT,
    },
)

graph = workflow.compile()
