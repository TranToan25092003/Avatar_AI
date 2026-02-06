# ==========================================================================
# Node Labels
# ==========================================================================
NODE_LABELS = {
    "vi": {
        "disambiguate": "🔍 Đang phân tích câu hỏi...",
        "classify": "📊 Đang phân loại chủ đề...",
        "rag_search": "📚 Đang tìm thông tin...",
        "clarify_question": "💭 Cần làm rõ thêm...",
        "general_chat": "💬 Đang soạn câu trả lời...",
        "script_node": "🎙️ Đang tạo giọng nói...",
    },
    "en": {
        "disambiguate": "🔍 Analyzing question...",
        "classify": "📊 Classifying topic...",
        "rag_search": "📚 Searching information...",
        "clarify_question": "💭 Need clarification...",
        "general_chat": "💬 Composing response...",
        "script_node": "🎙️ Generating voice...",
    },
}


# ==========================================================================
#  get node labels
# ==========================================================================


def get_node_label(node_name: str, language: str = "vi") -> str:
    """
    Lấy label theo node name và ngôn ngữ.
    Fallback về tiếng Việt nếu ngôn ngữ không hỗ trợ.
    """
    lang_labels = NODE_LABELS.get(language, NODE_LABELS["vi"])
    return lang_labels.get(node_name, "")
