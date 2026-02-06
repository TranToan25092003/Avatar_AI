// ==========================================================================
// Imports
// ==========================================================================
import { useState, useCallback, useRef } from "react";
import type { ChatResponse } from "../types/ChatResponse";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL;

// ==========================================================================
// Types
// ==========================================================================
export type ProgressEvent = {
  type: "progress";
  node: string;
  label: string;
};

type ChatStreamState = {
  isLoading: boolean;
  progress: string | null;
  response: ChatResponse | null;
  error: string | null;
};

// ==========================================================================
// Hook useChatStream (Native Fetch + Manual SSE parsing)
// ==========================================================================
export const useChatStream = () => {
  const [state, setState] = useState<ChatStreamState>({
    isLoading: false,
    progress: null,
    response: null,
    error: null,
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  // Function: Stream Chat
  const streamChat = useCallback(
    async (input: string, language: string = "vi") => {
      // 1. Reset State
      setState({
        isLoading: true,
        progress: null,
        response: null,
        error: null,
      });

      // 2. Cancel old request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const ctrl = new AbortController();
      abortControllerRef.current = ctrl;

      try {
        const res = await fetch(`${BACKEND_URL}/ai/v3/chat/progress`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input, language }),
          signal: ctrl.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        const reader = res.body?.getReader();
        if (!reader) {
          throw new Error("No readable stream");
        }

        const decoder = new TextDecoder();
        let buffer = "";

        // 3. Read stream
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          // Parse SSE events (format: "data: {...}\n\n")
          const lines = buffer.split("\n");
          buffer = lines.pop() || ""; // Keep incomplete line in buffer

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const jsonStr = line.slice(6).trim();
              if (!jsonStr || jsonStr === "[DONE]") continue;

              try {
                const event = JSON.parse(jsonStr);

                if (event.type === "progress") {
                  setState((prev) => ({ ...prev, progress: event.label }));
                } else if (event.type === "response") {
                  setState((prev) => ({
                    ...prev,
                    response: {
                      outputForHuman: event.text || "",
                      outputScripting: event.script || "",
                      audioData: event.audio || null,
                      metadata: event.is_rag
                        ? { node_source: "rag_node", tag: event.tag }
                        : null,
                    },
                  }));
                } else if (event.type === "error") {
                  throw new Error(event.message);
                }
              } catch (parseErr) {
                console.warn("SSE parse error:", parseErr, jsonStr);
              }
            }
          }
        }
      } catch (err: any) {
        if (err.name !== "AbortError") {
          console.error("Stream error:", err);
          setState((prev) => ({ ...prev, error: err.message }));
        }
      } finally {
        setState((prev) => ({ ...prev, isLoading: false, progress: null }));
      }
    },
    []
  );

  // Function: Stop Stream
  const stopStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    // Clear cả isLoading VÀ progress để UI không còn hiển thị trạng thái cũ
    setState((prev) => ({ ...prev, isLoading: false, progress: null }));
  }, []);

  return { ...state, streamChat, stopStream };
};
