# %%
from services.chains.classification import build_classify_chain
from services.chains.chat import build_chat_chain
from services.chains.script import build_script_chain
from services.chains.disambiguation import build_disambiguation_chain
from schemas.disambigutation import Disambiguation
from typing import AsyncGenerator
import logging
from typing import Union
from langchain_deepseek import ChatDeepSeek
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.chat_history import InMemoryChatMessageHistory
from langchain_core.messages import trim_messages
from langchain_core.runnables.history import RunnableWithMessageHistory
from langchain_core.runnables import Runnable
from langchain_core.language_models.chat_models import BaseChatModel
from prompts.classification import CLASSIFY_SYSTEM_PROMPT, CLASSIFY_USER_PROMPT
from prompts.disambiguation import DISAMBIGUATE_SYSTEM_PROMPT
from config import settings
from type_definitions.categories import ServiceCategory, get_categories_string
from type_definitions.lang_map import LANG_MAP
from prompts.system import SYSTEM_PROMPT, SCRIPT_EDITOR_PROMPT

logger = logging.getLogger(__name__)


# Schema for structured output
AI_RESULT_SCHEMA = {
    "type": "object",
    "properties": {
        "category": {"enum": [c.value for c in ServiceCategory]},
        "confidence": {"type": "number"},
        "reasoning": {"type": "string"},
    },
    "required": ["category", "confidence", "reasoning"],
}


class AiService:
    """AI Service for classification and chat with LLM"""

    # Model (supports DeepSeek or Gemini)
    model: BaseChatModel
    lite_model: BaseChatModel

    # Prompts
    classify_prompt: ChatPromptTemplate
    chat_prompt: ChatPromptTemplate
    script_prompt: ChatPromptTemplate

    # Chains (LCEL)
    classify_chain: Runnable
    chat_runnable: Runnable
    chat_chain: RunnableWithMessageHistory
    script_chain: Runnable

    # Message history store (session_id -> history)
    message_store: dict[str, InMemoryChatMessageHistory]

    # ==========================================================================
    # Constructor
    # ==========================================================================
    def __init__(self):
        self.model = self._create_model()
        self.lite_model = self._create_lite_model()

        # Message History Store
        self.message_store = {}
        # --- BUILD CHAINS ---

        # 1. Classification
        self.classify_chain = build_classify_chain(self.model)

        # 2. Chat (Truyền thêm self._get_session_history)
        self.chat_chain = build_chat_chain(self.model, self._get_session_history)

        # 3. Script Editor
        self.script_chain = build_script_chain(self.lite_model)

        # 4. Disambiguation
        self.disambiguate_chain = build_disambiguation_chain(self.model)

    # ==========================================================================
    # Lite model
    # ==========================================================================
    def _create_lite_model(self) -> BaseChatModel:
        """ """
        lite_model = ChatGoogleGenerativeAI(
            model="gemini-2.0-flash-lite",
            temperature=0,
            google_api_key=settings.GOOGLE_API_KEY,
        )

        return lite_model

    # ==========================================================================
    # Create model
    # ==========================================================================
    def _create_model(self) -> BaseChatModel:
        """Create LLM model based on provider config"""
        provider = settings.LLM_PROVIDER

        if provider == "gemini":
            logger.info("Using Gemini model")
            return ChatGoogleGenerativeAI(
                model="gemini-2.0-flash",
                temperature=0,
                google_api_key=settings.GOOGLE_API_KEY,
            )
        else:
            # Default to DeepSeek
            logger.info("Using DeepSeek model")
            return ChatDeepSeek(
                model="deepseek-chat",
                temperature=0,
                max_tokens=None,
                api_key=settings.DEEPSEEK_API_KEY,
                timeout=None,
            )

    # ==========================================================================
    # Session history
    # ==========================================================================
    def _get_session_history(
        self, session_id: str = "default"
    ) -> InMemoryChatMessageHistory:
        """Get or create session history"""
        if session_id not in self.message_store:
            self.message_store[session_id] = InMemoryChatMessageHistory()
        return self.message_store[session_id]

    # ==========================================================================
    # Classification
    # ==========================================================================
    async def classify(self, question: str) -> dict:
        """Classify user question into a category"""
        logger.debug(self.model)
        try:
            result = await self.classify_chain.ainvoke(
                {"question": question, "categories": get_categories_string()}
            )
            return result
        except Exception as e:
            logger.error(f"Classification error: {e}")
            raise

    # ==========================================================================
    # Chat
    # ==========================================================================
    async def chat(
        self,
        input_text: str,
        interrupted_context: str = None,
        language: str = None,
        session_id: str = "default",
    ) -> dict:
        """Chat with LLM"""
        try:
            lang_instruction = "Response in Vietnamese"

            full_input = input_text

            if interrupted_context:
                full_input = f'[Context: You were saying "{interrupted_context}" when user interrupted]\n{input_text}'

            if language:
                lang_instruction = LANG_MAP.get(language, "Response in English")

            # Get answer from chat chain (LCEL with ainvoke)
            answer_result = await self.chat_chain.ainvoke(
                {"input": full_input, "lang_instruction": lang_instruction},
                config={"configurable": {"session_id": session_id}},
            )
            raw_answer = answer_result.content

            return {
                "outputForHuman": raw_answer,
            }
        except Exception as e:
            logger.error(f"Chat error: {e}")
            raise

    # ==========================================================================
    # Clear memory
    # ==========================================================================
    async def clear_memory(self, session_id: str = "default"):
        """Clear conversation memory"""
        if session_id in self.message_store:
            self.message_store[session_id].clear()

    # ==========================================================================
    # Stream chat
    # ==========================================================================
    async def stream_chat(
        self,
        input_text: str,
        language: str = None,
        interrupted_context: str = None,
        session_id: str = "default",
    ) -> AsyncGenerator[str, None]:
        """Stream chat response"""
        try:
            lang_instruction = "Response in Vietnamese"
            if language:
                lang_instruction = LANG_MAP.get(language, "Response in English")

            final_input_text = input_text
            if interrupted_context:
                final_input_text = f'[Context: You were saying "{interrupted_context}" when user interrupted]\n{input_text}'

            async for chunk in self.chat_chain.astream(
                {
                    "input": final_input_text,
                    "lang_instruction": lang_instruction,
                },
                config={"configurable": {"session_id": session_id}},
            ):
                if hasattr(chunk, "content") and chunk.content:
                    yield chunk.content
        except Exception as e:
            logger.error(f"Stream chat error: {e}")
            raise

    # ==========================================================================
    # Format script
    # ==========================================================================
    async def format_script(self, text: str, language: str = "vi") -> str:
        """
        Format text to script
        """
        try:
            result = await self.script_chain.ainvoke(
                {"input": text, "language": language}
            )
            if hasattr(result, "content"):
                return result.content
            return result
        except Exception as e:
            logger.error(f"Format script error: {e}")
            return text

    # ==========================================================================
    # Disambiguate
    # ==========================================================================
    async def disambiguate(
        self, question: str, language: str = "vi", chat_history: list = None
    ):
        """
        Analyze and clean user input (Disambiguation).
        Args:
            question: User input (raw)
            language: Target language code (vi, en, etc.) from LANG_MAP
            chat_history: List of previous messages for context
        """
        # Trim messages to keep last 10
        trimmed_history = []
        if chat_history:
            trimmed_history = trim_messages(
                chat_history,
                token_counter=len,  # Count by number of messages (simple)
                max_tokens=10,  # Keep last 10 messages
                strategy="last",
                start_on="human",  # Ensure start with human message if possible
                include_system=False,
                allow_partial=False,
            )

        result = await self.disambiguate_chain.ainvoke(
            {
                "question": question,
                "language": language,
                "chat_history": trimmed_history,
            }
        )
        return result

    # end def


# Singleton instance
ai_service = AiService()

# %%
