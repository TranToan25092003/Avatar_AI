from langgraph.constants import END
from services.workflows.node import route_by_intent
from services.workflows.node import (
    disambiguate_input,
    classify_input,
    rag_search,
    return_disambiguation_response,
    script_formatter,
    handle_general_chat,
)
from type_definitions.node_name import NodeName
from services.workflows.state import RAGState
from langgraph.graph.state import StateGraph
from langgraph.checkpoint.memory import MemorySaver

memory = MemorySaver()


def build_graph():
    """
    Build LangGraph v2 workflow with MemorySaver.
    """
    graph = StateGraph(RAGState)

    # ==========================================================================
    # add nodes
    # ==========================================================================
    graph.add_node(NodeName.DISAMBIGUATE.value, disambiguate_input)
    graph.add_node(NodeName.CLASSIFY.value, classify_input)
    graph.add_node(NodeName.CLARIFY_QUESTION.value, return_disambiguation_response)
    graph.add_node(NodeName.RAG_SEARCH.value, rag_search)
    graph.add_node(NodeName.SCRIPT_NODE.value, script_formatter)
    graph.add_node(NodeName.GENERAL_CHAT.value, handle_general_chat)

    # ==========================================================================
    # add edges - Logic Flow
    # ==========================================================================
    graph.set_entry_point(NodeName.DISAMBIGUATE.value)

    # 1. Disambiguate -> Routing
    # If QUERY -> Classify (to get metadata) -> RAG
    # If AMBIGUOUS/CHITCHAT -> Clarify/Respond immediately
    graph.add_conditional_edges(
        NodeName.DISAMBIGUATE.value,
        route_by_intent,
        {
            NodeName.CLASSIFY.value: NodeName.CLASSIFY.value,
            NodeName.CLARIFY_QUESTION.value: NodeName.CLARIFY_QUESTION.value,
            NodeName.SCRIPT_NODE.value: NodeName.SCRIPT_NODE.value,
            NodeName.GENERAL_CHAT.value: NodeName.GENERAL_CHAT.value,
        },
    )

    # 2. Classify -> RAG Search (DIRECTLY)
    # We trust Disambiguate result. If it passed as QUERY, we search.
    # Classify is only for adding metadata (category, confidence) for RAG filters.
    graph.add_edge(NodeName.CLASSIFY.value, NodeName.RAG_SEARCH.value)

    graph.add_edge(NodeName.RAG_SEARCH.value, NodeName.SCRIPT_NODE.value)
    graph.add_edge(NodeName.SCRIPT_NODE.value, END)
    graph.add_edge(NodeName.CLARIFY_QUESTION.value, NodeName.SCRIPT_NODE.value)
    graph.add_edge(NodeName.GENERAL_CHAT.value, NodeName.SCRIPT_NODE.value)

    return graph


def compile_graph():
    """
    Compile graph
    """
    graph = build_graph()
    return (
        graph.compile(checkpointer=memory)
        .get_graph()
        .draw_mermaid_png(output_file_path="graph.png")
    )
