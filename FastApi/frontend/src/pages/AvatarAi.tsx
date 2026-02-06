import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { throttle } from "lodash";
import { type TTSControl } from "../hooks/test/playTTS";
import { useWebSpeechSTT } from "../hooks/useWebSpeechSTT"; // [NEW] Web Speech Hook
import Frame from "./Frame";
import {
  getGreetingVideo,
  getIdleVideo,
  getListeningVideo,
  getThinkingVideo,
  getSpeakingVideo,
} from "../types/VideoTypes";
import { useAvatarInteractive } from "../hooks/useAvatarInteractive";
import { AvatarState, type AvatarStateType } from "../types/AvatarTypes";
import ChatMessage from "../components/ChatMessage";
import { useChatStream } from "../hooks/useChatStream";

type Message = {
  from: "user" | "bot";
  text: string;
  metadata?: {
    node_source: string;
    tag: string;
  } | null;
};

const { video } = getSpeakingVideo();

// ==========================================================================
// Component AvatarAI
// ==========================================================================
const AvatarAI = () => {
  const audioRef = useRef<HTMLAudioElement | null>(null); //Reference đến <audio> element để control TTS playback
  const messagesEndRef = useRef<HTMLDivElement | null>(null); //Reference để auto-scroll chat xuống cuối
  const abortControllerRef = useRef<AbortController | null>(null); //Cancel HTTP request khi user interrupt
  const streamingResponseRef = useRef<string>(""); //Lưu AI response đang stream (để capture khi interrupt)
  const sttControlRef = useRef<TTSControl | null>(null); //Control TTS playback (pause/cancel)
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [playlist, setPlaylist] = useState<string[]>([]);
  const [isSpeaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stopper, setStopper] = useState<(() => void) | null>(null); //Function để stop STT session
  const [isRecording, setIsRecording] = useState(false);
  const [language, setLanguage] = useState<string>("vi"); // Default Vietnamese
  const {
    streamChat,
    stopStream,
    progress: chatProgress,
    response: chatResponse,
  } = useChatStream();

  // [NEW] Use Web Speech API Hook
  const { startRecording: startWebSpeech, stopRecording: stopWebSpeech } =
    useWebSpeechSTT();

  // Cleanup khi unmount (clear timers, abort requests)
  const handleFaceLostReset = useCallback(() => {
    console.log("🧹 Clearing chat history (face lost 8s)");
    setMessages([]);
    setInput("");
  }, []);

  const avatarInteractive = useAvatarInteractive(
    undefined,
    handleFaceLostReset,
  );

  const currentStateRef = useRef(avatarInteractive.state.currentState); //Lưu avatar state hiện tại (avoid stale closure)
  const hasStartDetection = useRef(false);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null); // Timer detect im lặng (cleanup)
  const isRecordingRef = useRef(false); // Track recording state for callbacks
  const isInitializingRef = useRef(false); //Chặn duplicate STT initialization
  const faceLostTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null); // Timer delay 2s khi mất face
  // const gazeLostTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null); // Timer delay 2s khi không nhìn màn hình
  const textStreamAbortRef = useRef(false); // Stop typing effect khi user interrupt

  // ==========================================================================
  // update process
  // ==========================================================================
  useEffect(() => {
    if (chatProgress) {
      setMessages((prev) => {
        const updated = [...prev];
        const lastIndex = updated.length - 1;
        // Chỉ update text của bot message cuối cùng
        if (lastIndex >= 0 && updated[lastIndex].from === "bot") {
          updated[lastIndex] = { ...updated[lastIndex], text: chatProgress };
        }
        return updated;
      });
    }
  }, [chatProgress]);

  // ==========================================================================
  // resolve response
  // ==========================================================================
  useEffect(() => {
    if (!chatResponse) return;

    const processResponse = async () => {
      const { outputForHuman, audioData, metadata } = chatResponse;
      console.log("✅ Final Response:", outputForHuman);

      // Reset abort flag before starting new response
      textStreamAbortRef.current = false;

      // A. Play Audio
      if (audioData) {
        const binaryString = atob(audioData);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: "audio/mpeg" });
        const audioUrl = URL.createObjectURL(blob);
        const audio = new Audio(audioUrl);

        audioRef.current = audio;
        audio.onplay = () => setSpeaking(true);
        audio.onpause = () => setSpeaking(false);
        audio.onended = () => {
          setSpeaking(false);
          URL.revokeObjectURL(audioUrl);
          avatarInteractive.handleTtsComplete();
        };
        audio.play().catch(console.error);
      }

      // B. Play Video
      setPlaylist([video]);

      // C. Typing Effect (Hiển thị text từng chữ)
      let currentInfo = "";
      const chunks = outputForHuman.split(" ");

      for (const chunk of chunks) {
        // Check if user interrupted - stop typing immediately
        console.log("Typing check abort:", textStreamAbortRef.current);
        if (textStreamAbortRef.current) {
          console.log(
            "⏹️ Typing effect aborted by user interrupt 0000000000000000000000",
          );
          break;
        }
        currentInfo += (currentInfo ? " " : "") + chunk;
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            from: "bot",
            text: currentInfo,
            metadata: metadata,
          };
          return updated;
        });
        await new Promise((r) => setTimeout(r, 100));
      }

      // D. Update State (only if not aborted)
      if (!textStreamAbortRef.current) {
        avatarInteractive.handleAiResponse(outputForHuman);
      }
    };

    processResponse();
  }, [chatResponse]);
  // --- [END NEW CODE] ---

  //Sync currentStateRef với avatar state
  useEffect(() => {
    return () => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }
      if (faceLostTimerRef.current) {
        clearTimeout(faceLostTimerRef.current);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      isInitializingRef.current = false;
    };
  }, []);

  useEffect(() => {
    currentStateRef.current = avatarInteractive.state.currentState;
  }, [avatarInteractive.state.currentState]);

  // ==========================================================================
  // face detection start
  // ==========================================================================
  useEffect(() => {
    const { state, startDetection } = avatarInteractive.faceDetection;

    if (state.isModelLoaded && !hasStartDetection.current) {
      console.log("Starting face detection");
      hasStartDetection.current = true;
      startDetection();
    }
  }, [avatarInteractive.faceDetection.state.isModelLoaded]);

  // ==========================================================================
  // avatar state machine
  // ==========================================================================
  useEffect(() => {
    const currentState = avatarInteractive.state.currentState;

    console.log(
      "🔄 useEffect triggered, state:",
      currentState,
      "isRecording:",
      isRecording,
    );

    // Greeting - when person is detected
    if (currentState === AvatarState.GREETING) {
      const greetingVid = getGreetingVideo();
      console.log("🙋 Playing greeting video");
      setPlaylist([greetingVid.video]);
    }

    // Listening - only play listening video if mic is ON
    // If mic is OFF (not recording), show idle video instead
    if (currentState === AvatarState.LISTENING) {
      if (isRecording) {
        const listeningVid = getListeningVideo();
        console.log("👂 Playing listening video (mic ON)");
        setPlaylist([listeningVid.video]);
      } else {
        const idleVid = getIdleVideo();
        console.log("🧘 State is LISTENING but mic OFF - playing idle video");
        setPlaylist([idleVid.video]);
      }
    }

    // Speaking - play sequence: idleToSpeaking -> speaking -> speakingToIdle
    if (currentState === AvatarState.SPEAKING) {
      const speakingVid = getSpeakingVideo();

      console.log(
        "🗣️ Playing speaking sequence: idleToSpeaking -> speaking -> speakingToIdle",
      );
      setPlaylist([speakingVid.video]);
    }

    // Thinking - thinking video
    if (currentState === AvatarState.THINKING) {
      const thinkingVid = getThinkingVideo();
      console.log("💭 Thinking mode - playing thinking video");
      setPlaylist([thinkingVid.video]);
    }

    // Idle - idle video
    if (currentState === AvatarState.IDLE) {
      const idleVid = getIdleVideo();
      console.log("🧘 Playing idle video");
      setPlaylist([idleVid.video]);
    }
  }, [avatarInteractive.state.currentState, isRecording]);

  // ==========================================================================
  // start mic by face detection
  // ==========================================================================
  useEffect(() => {
    const hasFace = avatarInteractive.state.hasFace;
    const currentState = avatarInteractive.state.currentState;
    // [DISABLED] Gaze detection - always consider looking straight
    // const isLookingStraight =
    //   avatarInteractive.faceDetection.state.isLookingStraight;
    const isLookingStraight = true; // Always true - gaze detection disabled

    //  state mic on
    const shouldHaveMicOn = currentState === AvatarState.LISTENING;

    // Helper function to stop mic
    const stopMic = (reason: string) => {
      console.log(`🔇 ${reason} - stopping microphone now`);

      isRecordingRef.current = false;
      setIsRecording(false);

      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }

      if (stopper) {
        try {
          stopper();
        } catch (e) {
          console.warn("Error stopping STT:", e);
        }
        setStopper(null);
      }

      setInput("");
    };

    // CASE 1: Face lost
    if (!hasFace && isRecording) {
      // [DISABLED] Cancel gaze timer if face is lost
      // if (gazeLostTimerRef.current) {
      //   clearTimeout(gazeLostTimerRef.current);
      //   gazeLostTimerRef.current = null;
      // }

      if (!faceLostTimerRef.current) {
        console.log("⏳ Face lost - starting 2s countdown before stopping mic");
        faceLostTimerRef.current = setTimeout(() => {
          stopMic("Face lost for 2s");
          faceLostTimerRef.current = null;
        }, 2000);
      }
    }
    // CASE 2: Face detected but not looking at screen
    else if (hasFace && !isLookingStraight && isRecording) {
      // Cancel face lost timer since face is detected
      if (faceLostTimerRef.current) {
        clearTimeout(faceLostTimerRef.current);
        faceLostTimerRef.current = null;
      }
    }
    // CASE 3: Face detected AND looking at screen
    else if (hasFace && isLookingStraight) {
      // Cancel both timers
      if (faceLostTimerRef.current) {
        console.log("✅ Face detected - cancelling face lost timer");
        clearTimeout(faceLostTimerRef.current);
        faceLostTimerRef.current = null;
      }

      // Start mic if not recording and should have mic on
      if (!isRecording && shouldHaveMicOn) {
        console.log(
          "🎤 Face detected & looking at screen - starting microphone",
        );
        // (async () => {
        //   await handleVoiceInputRealTime();
        // })();
      }
    }
  }, [
    avatarInteractive.state.hasFace,
    avatarInteractive.state.currentState,
    avatarInteractive.faceDetection.state.isLookingStraight,
  ]);

  // ==========================================================================
  // auto scroll chat
  // ==========================================================================
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ==========================================================================
  // Handle playlist exhaustion
  // ==========================================================================
  const handlePlaylistExhausted = useCallback(() => {
    setSpeaking(false);

    // greeting video done -> start listening
    if (avatarInteractive.state.currentState === AvatarState.GREETING) {
      console.log("greeting video done -> start listening");
      avatarInteractive.handleGreetingComplete();
      return;
    }

    // speaking video done -> start idle
    if (avatarInteractive.state.currentState === AvatarState.SPEAKING) {
      console.log("speaking video done -> start idle");
      avatarInteractive.handleTtsComplete();
    }
  }, [
    avatarInteractive.state.currentState,
    avatarInteractive.handleGreetingComplete,
    avatarInteractive.handleTtsComplete,
  ]);

  // ==========================================================================
  // send message
  // =========================================================================
  const sendMessage = throttle(
    async (messageText?: string) => {
      const textToSend = messageText || input;
      if (!textToSend.trim()) return;

      // Stop old processes
      if (abortControllerRef.current) abortControllerRef.current.abort();
      stopStream();

      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      if (sttControlRef.current) {
        sttControlRef.current.cancel?.();
        sttControlRef.current = null;
      }

      setLoading(true);
      avatarInteractive.transitionToState(AvatarState.THINKING);
      setInput("");

      setMessages((prev) => {
        let filtered = prev;
        const lastMsg = prev.length > 0 ? prev[prev.length - 1] : null;

        if (lastMsg && chatProgress) {
          filtered = [...prev.slice(0, -1)];
        }
        return [
          ...filtered,
          { from: "user", text: textToSend },
          { from: "bot", text: "..." },
        ];
      });
      try {
        await streamChat(textToSend, language);
      } catch (e) {
        console.error(e);
        setMessages((prev) => [
          ...prev,
          { from: "bot", text: "Lỗi kết nối..." },
        ]);
      } finally {
        setLoading(false);
      }
    },
    1000,
    { leading: true, trailing: false },
  );

  const lastProcessedTextRef = useRef<string>(""); // save last text send
  const lastProcessedTimeRef = useRef<number>(0); // save last time send

  // ==========================================================================
  // Real-time voice input
  // ==========================================================================
  const handleVoiceInputRealTime = async () => {
    // already initializing
    if (isInitializingRef.current) {
      console.log("⚠️ STT initialization already in progress - skipping");

      return;
    }

    isInitializingRef.current = true;

    try {
      console.log("🎙️ Starting voice input real time - fresh session");

      // Stop existing STT connection if any
      if (stopper) {
        console.log("🛑 Stopping previous STT session before starting new one");

        try {
          stopper();
        } catch (error) {
          console.warn("Error stopping previous STT:", error);
        }
        setStopper(null);
      }

      // if already recording, toggle off
      if (isRecordingRef.current) {
        console.log("🛑 User toggled mic OFF");
        setIsRecording(false);
        isRecordingRef.current = false;
        isInitializingRef.current = false;
        return;
      }

      setIsRecording(true);
      isRecordingRef.current = true;
      // Don't clear input on STT start - it removes displayed text on restart
      // setInput("");

      await new Promise((resolve) => setTimeout(resolve, 100));

      // === NEW: Web Speech API Logic ===
      startWebSpeech(
        language,
        (text) => {
          // [Logic copy from old onTranscript]
          if (!isRecordingRef.current) return;

          console.log("📥 WebSpeech partial:", text);
          flushSync(() => {
            setInput(text);
          });

          const currentState = currentStateRef.current;

          const isAiTalking = audioRef.current && !audioRef.current.paused;

          if (
            (isAiTalking ||
              currentState === AvatarState.SPEAKING ||
              currentState === AvatarState.THINKING) &&
            text.trim().length > 1
          ) {
            // cancel speaking and thinking
            if (abortControllerRef.current) {
              abortControllerRef.current.abort();
              abortControllerRef.current = null;
            }

            // Stop SSE stream process (typing effect)
            textStreamAbortRef.current = true; // [IMPORTANT] Dừng typing effect của message cũ

            setMessages((prev) => {
              const lastMsg = prev[prev.length - 1];

              const isProgress =
                lastMsg?.from === "bot" &&
                lastMsg.text &&
                (/[\p{Emoji}]/u.test(lastMsg.text) || lastMsg.text === "...");

              if (isProgress) {
                return [...prev.slice(0, -1)];
              }
              return prev;
            });
            stopStream();

            // Stop audio stream process
            if (audioRef.current && !audioRef.current.paused) {
              console.log("🔇 Tắt loa ngay lập tức");
              audioRef.current.pause();
              audioRef.current.currentTime = 0;
            }

            // Hủy TTS stream (nếu đang stream)
            if (sttControlRef.current) {
              sttControlRef.current.cancel?.();
              sttControlRef.current = null;
            }

            textStreamAbortRef.current = true;
            console.log("⏹️ Đã dừng typing effect");

            console.log("👂 Chuyển trạng thái sang Listening để nghe nốt câu");
            avatarInteractive.transitionToState(AvatarState.LISTENING);
          }
        },

        async (text) => {
          // [Logic copy from old onFinal]
          if (!isRecordingRef.current) return;

          const trimmedText = text.trim();
          if (!trimmedText) return;

          // [FIX] Deduplication logic
          const now = Date.now();
          if (
            trimmedText === lastProcessedTextRef.current &&
            now - lastProcessedTimeRef.current < 2000
          ) {
            console.log(
              "⚠️ Duplicate message detected, skipping:",
              trimmedText,
            );
            return;
          }

          lastProcessedTextRef.current = trimmedText;
          lastProcessedTimeRef.current = now;

          console.log("🚀 Sending message (keeping mic alive):", trimmedText);
          await sendMessage(trimmedText);
          setInput("");
        },
      );

      // Wrapper to conform to stopper signature
      setStopper(() => stopWebSpeech);
    } catch (error) {
      console.log("STT error: ", error);
      setIsRecording(false);
    } finally {
      isInitializingRef.current = false;
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 overflow-hidden">
      {/* Main Content Area */}
      <div className="flex-1 relative flex items-center justify-center p-4">
        {/* Avatar Video - Main View */}
        <div className="relative w-full max-w-md aspect-[9/16] bg-black rounded-2xl overflow-hidden shadow-2xl shadow-blue-500/20">
          <Frame
            masterAudioRef={audioRef}
            playlist={playlist}
            isIdle={
              avatarInteractive.state.currentState === AvatarState.IDLE ||
              playlist.length === 0
            }
            onPlaylistExhausted={handlePlaylistExhausted}
            loopVideo={
              avatarInteractive.state.currentState === AvatarState.THINKING ||
              avatarInteractive.state.currentState === AvatarState.LISTENING ||
              avatarInteractive.state.currentState === AvatarState.SPEAKING
            }
          />

          {/* Avatar State Badge */}
          <div className="absolute top-4 right-4 bg-black/60 backdrop-blur-sm text-white px-3 py-1.5 rounded-full text-sm font-medium flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full animate-pulse ${
                avatarInteractive.state.currentState === AvatarState.SPEAKING
                  ? "bg-green-400"
                  : avatarInteractive.state.currentState ===
                      AvatarState.THINKING
                    ? "bg-yellow-400"
                    : avatarInteractive.state.currentState ===
                        AvatarState.LISTENING
                      ? "bg-blue-400"
                      : "bg-gray-400"
              }`}
            />
            {avatarInteractive.state.currentState}
          </div>
        </div>

        {/* Face Detection PIP - Small Corner View */}
        <div className="absolute bottom-20 left-4 w-48 h-36 bg-black rounded-xl overflow-hidden shadow-lg border border-white/10 opacity-80 hover:opacity-100 transition-opacity">
          <video
            ref={avatarInteractive.faceDetection.videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          ></video>
          <canvas
            ref={avatarInteractive.faceDetection.canvasRef}
            className="absolute top-0 left-0 w-full h-full"
          ></canvas>

          {/* Mini Status Indicator */}
          <div className="absolute top-1 left-1 flex items-center gap-1 bg-black/70 px-1.5 py-0.5 rounded text-[10px] text-white">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                avatarInteractive.faceDetection.state.trackingMode === "none"
                  ? "bg-red-500"
                  : avatarInteractive.faceDetection.state.trackingMode ===
                      "multi"
                    ? "bg-orange-500"
                    : "bg-green-500"
              }`}
            />
            {avatarInteractive.faceDetection.state.trackingMode === "none"
              ? "No face"
              : avatarInteractive.faceDetection.state.trackingMode === "multi"
                ? `Multi (${
                    avatarInteractive.faceDetection.state.currentLandmarks
                      ?.multiFaceLandmarks?.length || 0
                  })`
                : "Tracking"}
          </div>

          {/* Stability Progress Mini Bar */}
          {avatarInteractive.faceDetection.state.trackingMode !== "none" && (
            <div className="absolute bottom-1 left-1 right-1 h-1 bg-gray-700 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  avatarInteractive.faceDetection.state.stabilityProgress >= 100
                    ? "bg-green-500"
                    : "bg-yellow-400"
                }`}
                style={{
                  width: `${avatarInteractive.faceDetection.state.stabilityProgress}%`,
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Chat Panel - Bottom */}
      <div className="flex flex-col bg-white/5 backdrop-blur-md border-t border-white/10 p-4 overflow-hidden">
        {/* Messages */}
        <div className="overflow-y-auto space-y-2 mb-3 max-h-[calc(25vh-100px)]">
          {messages.map((m, i) => (
            <ChatMessage
              key={i}
              index={i}
              from={m.from}
              text={m.text}
              metadata={m.metadata}
            ></ChatMessage>
          ))}
          {/* Invisible element to scroll to */}
          <div ref={messagesEndRef} />
        </div>

        {/* Input area */}
        <div className="flex gap-3 items-end">
          <textarea
            className="bg-white/10 border border-white/20 rounded-xl px-4 py-3 flex-1 resize-none overflow-hidden min-h-[44px] text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-transparent transition-all"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = e.target.scrollHeight + "px";
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Nhập tin nhắn... (Shift+Enter để xuống dòng)"
            rows={1}
          />

          {/* Language selector */}
          <select
            className="bg-white/10 border border-white/20 rounded-xl px-3 py-3 text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 cursor-pointer"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            title="Language"
          >
            <option value="vi" className="bg-slate-800">
              🇻🇳 VI
            </option>
            <option value="en" className="bg-slate-800">
              🇺🇸 EN
            </option>
            <option value="zh" className="bg-slate-800">
              🇨🇳 ZH
            </option>
            <option value="ja" className="bg-slate-800">
              🇯🇵 JA
            </option>
            <option value="ko" className="bg-slate-800">
              🇰🇷 KO
            </option>
            <option value="pt" className="bg-slate-800">
              🇵🇹 PT
            </option>
          </select>

          {/* Mic button */}
          <button
            className={`cursor-pointer px-4 py-3 rounded-xl font-medium min-w-[100px] transition-all ${
              isRecording
                ? "bg-red-500 text-white animate-pulse"
                : "bg-white/10 border border-white/20 text-white hover:bg-white/20"
            }`}
            onClick={handleVoiceInputRealTime}
            disabled={isRecording}
          >
            {isRecording ? "🔴 Đang nghe..." : "🎤 Mic"}
          </button>

          {/* Send button */}
          <button
            className="cursor-pointer bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => sendMessage()}
            disabled={loading}
          >
            {loading ? "⏳" : "Gửi ➤"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AvatarAI;
