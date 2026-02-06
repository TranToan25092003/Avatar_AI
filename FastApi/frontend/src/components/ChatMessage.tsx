import axios from "axios";
import { useState } from "react";
import LoadingIndicator from "./LoadingIndicator";

export type ChatMessageProps = {
  from: "user" | "bot";
  text: string;
  metadata?: {
    node_source: string;
    tag: string;
  } | null;
  index: number;
};

// Helper: Check if text is a loading/progress indicator
const isLoadingText = (text: string): boolean => {
  // Progress text starts with emoji like 🔍, 📚, 💭, ⏳ or is "..."
  const progressEmojis = ["🔍", "📚", "💭", "⏳", "📊", "✨", "🧠", "💬", "🎙️"];
  return (
    text === "..." || progressEmojis.some((emoji) => text.startsWith(emoji))
  );
};

const ChatMessage = ({ from, text, metadata, index }: ChatMessageProps) => {
  const [feedbackState, setFeedbackState] = useState<
    "idle" | "loading" | "submitted"
  >("idle");

  const submitFeedback = async (helpful: boolean) => {
    if (!metadata) return;

    setFeedbackState("loading");

    try {
      const payload = {
        tag: metadata.tag,
        helpful: helpful,
        content_snapshot: text.substring(0, 500),
      };

      await axios.post(import.meta.env.VITE_BACKEND_URL + "/feedback", payload);

      setFeedbackState("submitted");
      console.log("feedback submitted");
    } catch (error) {
      console.error("Feedback error:", error);
      setFeedbackState("idle");
    }
  };

  // Check if this is a loading state (bot message with progress text)
  const showLoadingIndicator = from === "bot" && isLoadingText(text);

  // Component return - AT TOP LEVEL, NOT INSIDE submitFeedback
  return (
    <div className={from === "user" ? "text-right" : "text-left"}>
      {showLoadingIndicator ? (
        <LoadingIndicator text={text === "..." ? "Đang kết nối..." : text} />
      ) : (
        <span
          className={`inline-block px-3 py-2 rounded-lg max-w-[80%] ${
            from === "user" ? "bg-blue-600 text-white" : "bg-gray-200"
          }`}
        >
          {text}
        </span>
      )}

      {from === "bot" &&
        metadata?.node_source === "rag_node" &&
        feedbackState === "idle" && (
          <div className="mt-1 flex gap-2 items-center">
            <span className="text-xs text-gray-500">
              Câu trả lời này có hữu ích không?
            </span>
            <button
              className="px-2 py-1 text-xs bg-green-100 hover:bg-green-200 text-green-700 rounded cursor-pointer"
              onClick={() => submitFeedback(true)}
            >
              ✅ Hữu ích
            </button>
            <button
              className="px-2 py-1 text-xs bg-orange-100 hover:bg-orange-200 text-orange-700 rounded cursor-pointer"
              onClick={() => submitFeedback(false)}
            >
              ⚠️ Chưa rõ
            </button>
          </div>
        )}

      {from === "bot" && feedbackState === "loading" && (
        <div className="mt-1 text-xs text-gray-400">⏳ Đang gửi...</div>
      )}

      {from === "bot" && feedbackState === "submitted" && (
        <div className="mt-1 text-xs text-gray-500">
          ✓ Cảm ơn phản hồi của bạn!
        </div>
      )}
    </div>
  );
};

export default ChatMessage;
