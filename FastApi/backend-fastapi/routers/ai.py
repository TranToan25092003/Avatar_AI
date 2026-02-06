from langchain_core.messages.human import HumanMessage
from type_definitions.node_name import NodeName
from services import ai_service, arcface_service
from fastapi import APIRouter, UploadFile, File, Request
from schemas import QuestionRequest, ChatRequest, ChatResponse, EmbeddingResponse
from fastapi.responses import StreamingResponse
from services.workflow import graph
from services.workflows.graph_v2 import build_graph
from langgraph.checkpoint.memory import MemorySaver
from schemas.chat import ResponseMetadata
from type_definitions.node_labels import get_node_label
import json

router = APIRouter()

workflow_v2 = build_graph().compile(checkpointer=MemorySaver())


# Classify user question into a category
@router.post("/classify")
async def classify(dto: QuestionRequest):
    """Classify user question into a category"""
    result = await ai_service.classify(dto.question)
    return result


# ==========================================================================
# Face Recognition
# ==========================================================================
@router.post("/extract-embedding", response_model=EmbeddingResponse)
async def extract_embedding(image: UploadFile = File(...)):
    """Extract face embedding from image"""
    try:
        if not image:
            return EmbeddingResponse(
                success=False, embedding=[], message="No image file provided"
            )

        content = await image.read()
        embedding = await arcface_service.extract_embedding(content)

        return EmbeddingResponse(success=True, embedding=embedding)

    except Exception as e:
        return EmbeddingResponse(success=False, embedding=[], message=str(e))


# ==========================================================================
# Chat
# ==========================================================================
@router.post("/chat", response_model=ChatResponse)
async def chat(body: ChatRequest):
    """Chat with LLM"""
    result = await ai_service.chat(
        body.input,
        body.interruptedContext,
        body.language.value if body.language else None,
    )
    return ChatResponse(**result)


# Clear conversation memory
@router.post("/clear-memory")
async def clear_memory():
    """Clear conversation memory"""
    await ai_service.clear_memory()
    return {"message": "Memory cleared"}


# ==========================================================================
# Chat Stream
# ==========================================================================
@router.post("/chat-stream")
async def chat_stream(request: Request, body: ChatRequest):
    """Chat with LLM stream"""

    async def generate():
        full_response = ""

        # Stream chat
        try:
            async for chunk in ai_service.stream_chat(
                body.input,
                body.language.value if body.language else None,
                body.interruptedContext,
            ):
                if await request.is_disconnected():  # Check if client disconnected
                    break
                full_response += chunk
                yield f"data: {chunk}\n\n"

            script_result = await ai_service.format_script(full_response)
            # Send each line of script separately to maintain SSE format
            for line in script_result.split("\n"):
                if line.strip():  # Skip empty lines
                    yield f"data: [SCRIPT]{line}\n\n"
            yield "data: [DONE]\n\n"

        except Exception as e:
            yield f"data: [ERROR] {str(e)}\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


# ==========================================================================
# Chat Stream V2
# ==========================================================================
@router.post("/v2/chat-stream")
async def generate(request: Request, dto: ChatRequest):
    """
    RAG Endpoint (Streaming)
    Flow: Classify -> Check Confidence -> (RAG Search OR Clarify)
    Output: Server-Sent Events (SSE)
    """

    async def generate():
        initial_state = {
            "question": dto.input,
            "language": dto.language.value if dto.language else "vi",
        }
        full_response = ""
        try:
            async for event in graph.astream_events(initial_state, version="v1"):
                kind = event["event"]
                node_name = event.get("metadata", {}).get("langgraph_node", "")

                if kind == "on_chat_model_stream" and node_name in [
                    NodeName.RAG_SEARCH,
                    NodeName.CLARIFY_QUESTION,
                    NodeName.GENERAL_CHAT,
                ]:
                    content = event["data"]["chunk"].content

                    if content:
                        full_response += content
                        if await request.is_disconnected():
                            break
                        yield f"data: {content}\n\n"

            if full_response:
                script_result = await ai_service.format_script(full_response)
                for line in script_result.split("\n"):
                    if line.strip():
                        yield f"data: [SCRIPT]{line}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as e:
            yield f"data: [ERROR] {str(e)}\n\n"
            print(f"RAG Stream Error: {e}")

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


# ==========================================================================
# Chat v3
# ==========================================================================
@router.post("/v3/chat")
async def chat_v3(dto: ChatRequest):
    """ """

    initial_state = {
        "question": dto.input,
        "language": dto.language.value if dto.language else "vi",
        "messages": [HumanMessage(content=dto.input)],  # Add user message
    }

    config = {"configurable": {"thread_id": "1"}}
    print(f"🧵 Session ID: {config['configurable']['thread_id']}")

    try:
        result = await workflow_v2.ainvoke(initial_state, config=config)
        raw_response = result.get("rag_response", "")
        script_response = result.get("script_response", raw_response)
        audio_data = result.get("audio_data")
        metadata = None

        if result.get("is_rag_response"):
            metadata = ResponseMetadata(
                node_source="rag_node", tag=result.get("rag_tag", "unknown")
            )

        return ChatResponse(
            outputForHuman=raw_response,
            outputScripting=script_response,
            audioData=audio_data,
            metadata=metadata,
        )

    except Exception as e:
        print(f"Chat Error: {e}")
        return ChatResponse(
            outputForHuman="Đã xảy ra lỗi. Vui lòng thử lại.",
            outputScripting="",
            audioData=None,
            metadata=None,
        )


# ==========================================================================
# Chat v3 streaming Progress
# ==========================================================================
@router.post("/v3/chat/progress")
async def chat_v3_progress(dto: ChatRequest):
    """
    SSE endpoints return progress events and final response
    """

    language = dto.language.value if dto.language else "vi"

    async def event_generator():
        initial_state = {
            "question": dto.input,
            "language": language,
            "messages": [],
        }

        config = {"configurable": {"thread_id": "1"}}
        print(f"🧵 Session ID: {config['configurable']['thread_id']}")

        try:
            # store final state
            final_state = None

            #  stream event
            async for event in workflow_v2.astream_events(
                initial_state, config=config, version="v2"
            ):
                event_type = event.get("event")
                event_name = event.get("name", "")

                # Node start
                if event_type == "on_chain_start":
                    print(f"📍 Event name: {event_name}")
                    label = get_node_label(event_name, language)

                    # only send if node has label
                    if label:
                        progress_data = {
                            "type": "progress",
                            "node": event_name,
                            "label": label,
                        }

                        yield f"data: {json.dumps(progress_data, ensure_ascii=False)}\n\n"

                # finish graph
                if event_type == "on_chain_end" and event_name == "LangGraph":
                    final_state = event.get("data", {}).get("output", {})

            # send final response
            if final_state:
                response_data = {
                    "type": "response",
                    "text": final_state.get("rag_response", ""),
                    "script": final_state.get("script_response", ""),
                    "audio": final_state.get("audio_data"),
                    "is_rag": final_state.get("is_rag_response", False),
                    "tag": final_state.get("rag_tag"),
                }

                yield f"data: {json.dumps(response_data, ensure_ascii=False)}\n\n"

            # done
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception as e:
            print(f"❌ Progress Error: {e}")
            error_data = {"type": "error", "message": str(e)}
            yield f"data: {json.dumps(error_data, ensure_ascii=False)}\n\n"

    # return streaming with SSE headers
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
