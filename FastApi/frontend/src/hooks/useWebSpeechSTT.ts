// Import React hooks cần thiết
import { useRef, useState, useCallback, useEffect } from "react";

// Định nghĩa interface cho SpeechRecognition (vì TypeScript lib chuẩn chưa chắc đã có đủ type cho Webkit)
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
  onend: () => void;
  onstart: () => void;
}

// Mở rộng window object để hỗ trợ webkitSpeechRecognition
declare global {
  interface Window {
    SpeechRecognition: {
      new (): SpeechRecognition;
    };
    webkitSpeechRecognition: {
      new (): SpeechRecognition;
    };
  }
}

// Interface cho kết quả trả về của hook
interface UseWebSpeechSTTResult {
  isRecording: boolean;
  isSupported: boolean;
  startRecording: (
    languageCode: string,
    onTranscript: (text: string) => void,
    onFinal: (text: string) => void,
  ) => void;
  stopRecording: () => void;
  error: string | null;
}

export const useWebSpeechSTT = (): UseWebSpeechSTTResult => {
  const [isRecording, setIsRecording] = useState(false);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const isSupportedRef = useRef(
    typeof window !== "undefined" &&
      !!(window.SpeechRecognition || window.webkitSpeechRecognition),
  );

  const lastInterimRef = useRef<string>("");

  // Lưu reference callback để tránh closure stale khi auto-restart
  const onTranscriptRef = useRef<((text: string) => void) | null>(null);
  const onFinalRef = useRef<((text: string) => void) | null>(null);

  // Flag để kiểm soát việc auto-restart (nếu user chưa bấm stop mà browser tự ngắt)
  const shouldBeRecordingRef = useRef(false);
  const currentLangRef = useRef("vi-VN");

  /**
   * Khởi tạo SpeechRecognition instance
   */
  const initRecognition = useCallback(() => {
    if (!isSupportedRef.current) return null;

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    // Cấu hình
    recognition.continuous = true; // Tiếp tục nghe ngay cả khi ngắt quãng
    recognition.interimResults = true; // Trả về cả kết quả tạm thời (đang nói)

    // Xử lý sự kiện khi có kết quả
    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interimTranscript = "";
      let finalTranscript = "";

      // Browse the latest results from resultIndex
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      // clear timer when get a new result
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }

      // Gọi callback interim (cho hiệu ứng gõ chữ realtime)
      if (interimTranscript && onTranscriptRef.current) {
        onTranscriptRef.current(interimTranscript);
        lastInterimRef.current = interimTranscript;
      }

      // Gọi callback final (khi đã chốt câu)
      if (finalTranscript && onFinalRef.current) {
        // QUAN TRỌNG: Clear timer TRƯỚC khi gọi onFinal để tránh duplicate
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        lastInterimRef.current = "";
        onFinalRef.current(finalTranscript);
      }

      // plan bomb - chỉ set timer nếu chưa có final transcript
      if (!finalTranscript) {
        silenceTimerRef.current = setTimeout(() => {
          console.log("⚡ Silence Timeout: 1000ms -> Force STOP!");
          if (lastInterimRef.current && onFinalRef.current) {
            console.log("sending last interim as final");
            const textToSend = lastInterimRef.current;
            lastInterimRef.current = ""; // Clear TRƯỚC khi gọi để tránh duplicate
            onFinalRef.current(textToSend);
          }
          // [FIX] Tắt flag auto-restart để mic tắt hẳn sau 1s silence
          shouldBeRecordingRef.current = false;
          recognition.stop();
        }, 1000);
      }
    };

    // Xử lý lỗi
    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.error("Web Speech API Error:", event.error);

      // Một số lỗi nhẹ có thể bỏ qua hoặc auto-retry
      if (event.error === "no-speech") {
        // Không nghe thấy gì -> ignore
        return;
      }

      setError(event.error);
      setIsRecording(false);
      shouldBeRecordingRef.current = false;
    };

    // Xử lý khi kết thúc - không auto-restart, luôn tắt mic
    recognition.onend = () => {
      console.log("Web Speech API stopped.");
      shouldBeRecordingRef.current = false;
      setIsRecording(false);
    };

    return recognition;
  }, []);

  /**
   * Hàm bắt đầu ghi âm
   */
  const startRecording = useCallback(
    (
      languageCode: string,
      onTranscript: (text: string) => void,
      onFinal: (text: string) => void,
    ) => {
      if (!isSupportedRef.current) {
        setError("Browser not supported");
        return;
      }

      // Mapping language code nếu cần (ví dụ 'vi' -> 'vi-VN')
      let lang = languageCode;
      if (lang === "vi") lang = "vi-VN";
      if (lang === "en") lang = "en-US";
      if (lang === "ja") lang = "ja-JP";
      if (lang === "zh") lang = "zh-CN";
      if (lang === "pt") lang = "pt-BR";
      if (lang === "ko") lang = "ko-KR";

      console.log(`🎤 Starting Web Speech API with language: ${lang}`);

      // Reset state
      setError(null);
      onTranscriptRef.current = onTranscript;
      onFinalRef.current = onFinal;
      currentLangRef.current = lang;
      shouldBeRecordingRef.current = true;

      // Khởi tạo hoặc lấy instance cũ
      if (!recognitionRef.current) {
        const recognition = initRecognition();
        if (recognition) {
          recognitionRef.current = recognition;
        }
      }

      // Start
      if (recognitionRef.current) {
        recognitionRef.current.lang = lang;
        try {
          recognitionRef.current.start();
          setIsRecording(true);
        } catch (e) {
          console.error(
            "Cannot start recognition (maybe already started?):",
            e,
          );
          // Nếu lỗi do đã start rồi thì stop rồi start lại
          recognitionRef.current.stop();
          setTimeout(() => {
            if (shouldBeRecordingRef.current && recognitionRef.current) {
              recognitionRef.current.start();
              setIsRecording(true);
            }
          }, 100);
        }
      }
    },
    [initRecognition],
  );

  /**
   * Hàm dừng ghi âm
   */
  const stopRecording = useCallback(() => {
    console.log("🛑 Stopping Web Speech API...");

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    shouldBeRecordingRef.current = false; // Set flag false để onend không auto-restart
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  // Cleanup khi unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        shouldBeRecordingRef.current = false;
        recognitionRef.current.stop();
      }
    };
  }, []);

  return {
    isRecording,
    isSupported: isSupportedRef.current,
    startRecording,
    stopRecording,
    error,
  };
};
