import json
from langchain_core.messages.ai import AIMessage
from langchain_core.messages.human import HumanMessage
from type_definitions.node_name import NodeName
from schemas.disambigutation import Disambiguation
from type_definitions.intent_type import IntentType
from services.ai_service import ai_service
from services.workflows.state import RAGState
from services.embedding_service import embedding_service
from utils.redis_cache import get_semantic_cache
from utils.redis_cache import check_with_language
from utils.redis_cache import store_with_language
from services.tts_service import TTSService, get_tts_service
from langchain_core.messages import trim_messages
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from prompts.system import SYSTEM_PROMPT
from type_definitions.lang_map import LANG_MAP


# Node 1: Analyze user input (+ Cache Check)
async def disambiguate_input(state: RAGState) -> RAGState:
    """
    Node 1: Analyze user input.
    CHECK CACHE FIRST - if hit, skip entire workflow.
    """
    question = state["question"]
    language = state.get("language", "vi")
    chat_history = state.get("messages", [])

    # Add current user question to messages (for context in next turn)
    new_messages = [HumanMessage(content=question)]

    cache = get_semantic_cache()

    # phase 1: check origin question
    if cache:

        cached = check_with_language(prompt=question, language=language)

        if cached:
            print(f"🎯 Cache HIT: {question[:50]}...")
            try:
                data = json.loads(cached["response"])
                raw_text = data.get("raw", "")
                script_text = data.get("script", "")
                audio_data = data.get("audio_data")
                return {
                    "rag_response": raw_text,
                    "script_response": script_text,
                    "cache_hit": True,
                    "is_rag_response": True,
                    "rag_tag": "cached",
                    "audio_data": audio_data,
                    "messages": new_messages,
                }
            except json.JSONDecodeError:
                # Fallback for old cache format
                return {
                    "script_response": cached["response"],
                    "cache_hit": True,
                    "is_rag_response": True,
                    "rag_tag": "cached",
                    "messages": new_messages,
                }

    print(f"❌ Phase 1 Cache MISS: {question[:50]}...")
    print(
        f"📜 Chat History ({len(chat_history)} msgs): {chat_history[-3:] if chat_history else 'EMPTY'}"
    )
    result = await ai_service.disambiguate(
        question=question, language=language, chat_history=chat_history
    )

    suggested_topics = []

    if result and result.intent_type == IntentType.AMBIGUOUS:
        # semantic search to find top 3 documents related to the question
        docs = await embedding_service.search_all(query=question, top_k=3)

        seen_titles = set()
        # extract unique titles from results
        for doc in docs:
            title = doc.metadata.get("title", "")
            if title and title not in seen_titles:
                # clean title
                clean_title = (
                    " ".join(title.split()[1:]) if title[0].isdigit() else title
                )
                suggested_topics.append(clean_title)
                seen_titles.add(title)
        print(f"🔍 AMBIGUOUS - Suggested topics: {suggested_topics}")
    refined_query = (
        result.refined_query if result and result.refined_query else question
    )

    if cache and refined_query != question:
        cached = check_with_language(prompt=refined_query, language=language)
        if cached:
            print(f"🎯 Phase 2 Cache HIT (refined): {refined_query[:50]}...")
            try:
                data = json.loads(cached["response"])
                raw_text = data.get("raw", "")
                script_text = data.get("script", "")
                audio_data = data.get("audio_data")
                return {
                    "rag_response": raw_text,
                    "script_response": script_text,
                    "cache_hit": True,
                    "is_rag_response": True,
                    "rag_tag": "cached",
                    "audio_data": audio_data,
                    "dispersed_result": result,
                    "messages": new_messages,
                }
            except json.JSONDecodeError:
                pass  # Fallback for old cache format

    print(f"❌ Phase 2 Cache MISS: {refined_query[:50]}...")

    return {
        "dispersed_result": result,
        "question": question,
        "cache_hit": False,
        "messages": new_messages,
        "suggested_topics": suggested_topics,
    }


# ==========================================================================
# Node: Classify input
# ==========================================================================
async def classify_input(state: RAGState) -> RAGState:
    """
    Node 2: categorize user input
    """
    print("🟡 NODE: classify_input")

    dispersed = state.get("dispersed_result")
    if dispersed and dispersed.refined_query:
        question = dispersed.refined_query
    else:
        question = state.get("question")

    result = await ai_service.classify(question=question)
    print(
        f"   → category: {result.get('category')} | confidence: {result.get('confidence')}"
    )
    return {"classification": result}


# ==========================================================================
# Node: RAG search (no caching here - moved to start/end)
# ==========================================================================
async def rag_search(state: RAGState) -> RAGState:
    """
    Node 3: Search knowledge base.
    Caching is handled at disambiguate (check) and script_formatter (store).
    """
    print("🔵 NODE: rag_search")

    dispersed = state.get("dispersed_result")
    question = state["question"]
    if dispersed and dispersed.refined_query:
        question = dispersed.refined_query

    classification = state.get("classification", {})
    tag = classification.get("category")
    confidence = classification.get("confidence", 0.0)
    language = state.get("language", "vi")

    answer = await embedding_service.rag_answer(
        query=question, tag=tag, confidence=confidence, language=language
    )

    return {"rag_response": answer, "is_rag_response": True, "rag_tag": tag}


# ==========================================================================
# Node: Return disambiguation response
# ==========================================================================
async def return_disambiguation_response(state: RAGState) -> RAGState:
    """
    Node: Return disambiguation response với dynamic topic suggestions.

    Sử dụng suggested_topics từ Pinecone search thay vì hardcoded list.
    Response được translate theo language của user.
    """
    print("🟣 NODE: return_disambiguation_response")
    result: Disambiguation = state["dispersed_result"]
    language = state.get("language", "vi")
    suggested_topics = state.get("suggested_topics", [])

    # Nếu có dynamic suggestions VÀ intent là AMBIGUOUS
    if suggested_topics and result.intent_type == IntentType.AMBIGUOUS:
        topics_str = ", ".join(suggested_topics)

        # ======================================================================
        # Response templates - Đa ngôn ngữ theo LANG_MAP
        # ======================================================================
        templates = {
            "vi": f"Bạn muốn hỏi về chủ đề nào? Tôi có thể giúp bạn về: {topics_str}.",
            "en": f"Which topic are you asking about? I can help you with: {topics_str}.",
            "zh": f"您想询问哪个主题？我可以帮助您了解：{topics_str}。",
            "ja": f"どのトピックについてお聞きになりたいですか？{topics_str} についてお手伝いできます。",
            "ko": f"어떤 주제에 대해 문의하시겠습니까? {topics_str} 에 대해 도움을 드릴 수 있습니다.",
            "pt": f"Qual tópico você gostaria de perguntar? Posso ajudá-lo com: {topics_str}.",
        }

        response = templates.get(language, templates["vi"])
    else:
        # Fallback: dùng user_response từ LLM (đã được LLM translate theo language)
        response = result.user_response

    return {
        "rag_response": response,
        "is_rag_response": False,
        "rag_tag": None,
    }


# ==========================================================================
# Node: Script formatter (+ Cache Store for QUERY only)
# ==========================================================================
async def script_formatter(state: RAGState) -> RAGState:
    """
    Final node: Format the response as an audio script with emotion tags for TTS.
    STORE CACHE only for QUERY intent (not CHITCHAT/AMBIGUOUS).
    """
    print("🏁 NODE: script_formatter")
    language = state.get("language", "vi")

    tts = get_tts_service()

    # Skip if already from cache
    if state.get("cache_hit"):
        # Still need to record the AI response to memory
        rag_response = state.get("rag_response", "")
        script_response = state.get("script_response", "")

        audio_data = state.get("audio_data")
        if audio_data:
            print("audio is cache 💋💋💋")
        if not audio_data and script_response:
            print("audio is not cache 👀👀👀")
            audio_data = tts.speak_and_get_base64(script_response, language=language)

        return {
            "messages": [
                AIMessage(content=rag_response),
            ],
            "audio_data": audio_data,
        }

    raw_text = state.get("rag_response", "")

    if not raw_text:
        return {"script_response": "", "audio_data": None}

    formatted = await ai_service.format_script(raw_text, language=language)
    audio_data = None

    if formatted:

        audio_data = tts.speak_and_get_base64(formatted, language=language)

    # Only cache responses from rag_search (QUERY + high confidence)
    dispersed = state.get("dispersed_result")
    classification = state.get("classification", {})
    confidence = classification.get("confidence", 0.0)

    is_query = dispersed and dispersed.intent_type == IntentType.QUERY.value
    is_high_confidence = confidence >= 0.5

    if is_query and is_high_confidence:

        refined_question = (
            dispersed.refined_query
            if dispersed and dispersed.refined_query
            else state.get("question", "")
        )
        cache_data = json.dumps(
            {"raw": raw_text, "script": formatted, "audio_data": audio_data}
        )
        store_with_language(
            prompt=refined_question, response=cache_data, language=language
        )
    else:
        print(f"⏭️ Skip cache (low confidence or not QUERY)")

    # Return script AND append AI message to history
    return {
        "script_response": formatted,
        "messages": [AIMessage(content=raw_text)],
        "audio_data": audio_data,
    }


# ==========================================================================
# Node: Route by intent (with cache hit check)
# ==========================================================================
def route_by_intent(state: RAGState) -> str:
    """
    Routing function for LangGraph conditional edges.

    Returns:
    - "script_node": If CACHE HIT → skip to script directly
    - "return_response": If AMBIGUOUS or CHITCHAT → return user_response immediately
    - "classify": If QUERY → continue classifying and RAG search
    """
    # Check cache hit first - skip entire workflow
    if state.get("cache_hit"):
        return NodeName.SCRIPT_NODE.value

    result: Disambiguation = state.get("dispersed_result")
    print("=" * 50)
    print(state.get("dispersed_result"))
    print(state.get("messages"))
    print(state.get("rag_response"))
    print("=" * 50)
    if result is None:
        return NodeName.CLARIFY_QUESTION.value

    intent = result.intent_type

    if intent == IntentType.QUERY.value or intent == IntentType.QUERY.value:
        return NodeName.CLASSIFY.value

    if intent == IntentType.CHITCHAT.value or intent == IntentType.CHITCHAT:
        return NodeName.GENERAL_CHAT.value

    return NodeName.CLARIFY_QUESTION.value


# ==========================================================================
# Node: Handle general chat intent (Social/Chitchat)
# ==========================================================================
async def handle_general_chat(state: RAGState) -> RAGState:
    """
    Node: Handle general chat intent (Social/Chitchat).
    Uses the LLM to generate a situational response.
    """
    print("💬 NODE: handle_general_chat")
    question = state["question"]
    lang = state.get("language")
    chat_history = state.get("messages", [])

    trimmed_history = trim_messages(
        chat_history,
        token_counter=len,
        max_tokens=20,
        strategy="last",
        start_on="human",
        include_system=False,
        allow_partial=False,
    )

    lang_instruction = LANG_MAP.get(lang, "Response in Vietnamese")
    prompt = ChatPromptTemplate.from_messages(
        [
            ("system", SYSTEM_PROMPT),
            MessagesPlaceholder(variable_name="history"),
            ("human", "{input}"),
        ]
    )

    chain = prompt | ai_service.model

    result = await chain.ainvoke(
        {
            "input": question,
            "lang_instruction": lang_instruction,
            "history": trimmed_history,
        }
    )

    return {
        "rag_response": result.content,
        "is_rag_response": False,
        "rag_tag": None,
    }
