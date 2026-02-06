import { CommitStrategy, ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { RealtimeEvents, Scribe } from "@elevenlabs/client";
import axios from "axios";

if (typeof window !== "undefined") {
  const originalOnError = window.onerror;
  window.onerror = (message, source, lineno, colno, error) => {
    // Ignore Scribe WebSocket errors
    if (
      typeof message === "string" &&
      message.includes("WebSocket is not connected")
    ) {
      return true; // Prevent error from propagating
    }
    // Call original handler if exists
    if (originalOnError) {
      return originalOnError(message, source, lineno, colno, error);
    }
    return false;
  };
}

const API_KEY = import.meta.env.VITE_ELEVENLABS_API_KEY;
const client = new ElevenLabsClient({
  apiKey: API_KEY,
});

/**
 * TTS control
 */
export interface TTSControl {
  audio: HTMLAudioElement;
  cancel: () => void;
}

export interface STTConnection {
  stop: () => void;
  reset: () => void;
}

/**
 * Play TTS from text
 * @param text - Text need to convert to audio
 * @param voiceId - Voice ID
 * @returns Promise<TTSControl>
 */
export const playTTSStream = async (
  text: string,
  voiceId = "deC6NEXcbavaVWbzjgzb"
): Promise<TTSControl> => {
  let isCancelled = false;

  // 1. call ElevenLabs TTS as stream
  const stream = await client.textToSpeech.stream(
    voiceId,
    {
      text,
      modelId: "eleven_v3", // or eleven_multilingual_v2
      outputFormat: "mp3_44100_128", // to use audio/mpeg
    },
    {
      queryParams: {
        speed: 0.2,
      },
    }
  );

  // 2. create MediaSource to append chunk into audio tag
  const mediaSource = new MediaSource();
  const audio = new Audio();
  const objectURL = URL.createObjectURL(mediaSource);
  audio.src = objectURL;

  // cancel
  const cancel = () => {
    isCancelled = true;
    audio.pause();
    audio.currentTime = 0;
    audio.src = "";
    if (mediaSource.readyState === "open") {
      try {
        mediaSource.endOfStream();
      } catch (error) {
        console.log(error);
      }
    }

    URL.revokeObjectURL(objectURL);
  };

  // play audio
  mediaSource.addEventListener("sourceopen", async () => {
    // 3. create SourceBuffer to append chunk into audio tag
    const mimeType = "audio/mpeg";
    if (!MediaSource.isTypeSupported(mimeType)) {
      console.error("MIME type not supported:", mimeType);
      mediaSource.endOfStream();
      return;
    }

    const sourceBuffer = mediaSource.addSourceBuffer(mimeType);
    const reader = stream.getReader();

    let isDone = false;
    let appending = false;
    const queue: Uint8Array[] = [];

    const processQueue = () => {
      if (appending) return;
      if (queue.length === 0) return;
      if (mediaSource.readyState !== "open") return;

      const chunk = queue.shift()!;
      const arrayBuffer = chunk.buffer.slice(
        chunk.byteOffset,
        chunk.byteOffset + chunk.byteLength
      ) as ArrayBuffer;
      appending = true;
      sourceBuffer.appendBuffer(arrayBuffer);
    };

    sourceBuffer.addEventListener("updateend", () => {
      appending = false;

      if (queue.length > 0) {
        // còn chunk thì append tiếp
        processQueue();
      } else if (
        isDone &&
        !sourceBuffer.updating &&
        mediaSource.readyState === "open"
      ) {
        // hết chunk và stream done -> kết thúc stream
        try {
          mediaSource.endOfStream();
        } catch (e) {
          console.warn("endOfStream error:", e);
        }
      }
    });

    // 4. read chunk from stream and push to queue
    while (true) {
      const { done, value } = await reader.read();

      if (isCancelled) {
        reader.cancel();
        break;
      }
      if (done) break;
      if (value) {
        queue.push(value);
        processQueue();
      }
    }

    isDone = true;

    // if no more chunk to append and stream is done
    if (
      !sourceBuffer.updating &&
      queue.length === 0 &&
      mediaSource.readyState === "open"
    ) {
      try {
        mediaSource.endOfStream();
      } catch (e) {
        console.warn("endOfStream error:", e);
      }
    }
  });

  // cleanup
  audio.addEventListener(
    "ended",
    () => {
      return URL.revokeObjectURL(objectURL);
    },
    {
      once: true,
    }
  );

  return { audio, cancel }; //
};

/**
 * Speech to Text options
 */
export interface SttOptions {
  maxDurationMs?: number;
  language?: string;
}

/**
 * Record microphone
 * @param maxDurationMs - Maximum duration of recording
 * @returns Promise<Blob>
 */
export const recordMicrophone = async (
  maxDurationMs: number = 20000,
  silenceTimeout: number = 3000
): Promise<Blob> => {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

  // create audio context to detect silence
  const audioContext = new AudioContext();
  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const dataArray = new Uint8Array(analyser.frequencyBinCount);

  const mediaRecorder = new MediaRecorder(stream, {
    mimeType: "audio/webm",
  });

  const audioChunks: Blob[] = [];

  let silenceStart: number | null = null;
  let checkIntervalId: number;

  return new Promise(async (resolve, reject) => {
    // on data available
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };

    // cleanup
    const cleanup = () => {
      clearInterval(checkIntervalId);
      stream.getTracks().forEach((t) => t.stop());
      audioContext.close();
    };

    // stope recording
    mediaRecorder.onstop = () => {
      cleanup();

      const audioBlob = new Blob(audioChunks, { type: "audio/webm" });
      resolve(audioBlob);
    };

    // error recording
    mediaRecorder.onerror = (event) => {
      cleanup();
      reject(new Error("Recording error: " + event));
    };

    mediaRecorder.start();
    console.log("🎤 Recording... (auto stop after " + maxDurationMs + "ms)");

    checkIntervalId = window.setInterval(() => {
      analyser.getByteFrequencyData(dataArray);
      const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
      const isSilent = average < 10;
      if (isSilent) {
        if (!silenceStart) silenceStart = Date.now();
        else if (Date.now() - silenceStart >= silenceTimeout) {
          console.log("🔇 silence 2s -> stop recording");
          mediaRecorder.stop();
        }
      } else {
        silenceStart = null; // reset
      }
    }, 100);

    setTimeout(() => {
      if (mediaRecorder.state === "recording") {
        mediaRecorder.stop();

        console.log("Recording stopped");
      }
    }, maxDurationMs);
  });
};

/**
 * Transcribe audio to text
 * @param audioBlob - Audio blob
 * @param language - Language code
 * @returns Promise<string>
 */
export const transcribeAudio = async (
  audioBlob: Blob,
  language?: string
): Promise<string> => {
  const audioFile = new File([audioBlob], "recording.webm", {
    type: audioBlob.type,
  });

  const result = await client.speechToText.convert({
    file: audioFile,
    modelId: "scribe_v2_realtime",
    languageCode: language,
  });

  if (typeof result === "string") return result;

  const text = (result as any).text || "";
  return text;
};

/**
 * Start real-time Speech-to-Text
 * @param onTranscript callback function to receive real-time transcript
 * @param onFinal callback function to receive final transcript
 * @param languageCode language code (e.g., "vi" for Vietnamese, "en" for English)
 */
export const startRealTimeSTT = async (
  onTranscript: (text: string) => void,
  onFinal: (text: string) => void,
  languageCode: string = "vi" // Default to Vietnamese
) => {
  let micStream: MediaStream | null = null;

  try {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        sampleRate: 16000,
        channelCount: 1,
      },
    });

    console.log("🎤 Microphone stream acquired");
  } catch (error) {
    console.error("❌ Failed to get microphone:", error);
    throw new Error("Cannot access microphone");
  }

  // get token
  const response = await axios.post(
    "https://api.elevenlabs.io/v1/single-use-token/realtime_scribe",
    {},
    {
      headers: {
        "xi-api-key": API_KEY,
      },
    }
  );

  const token = response.data?.token;

  if (!token) {
    // Stop microphone nếu không lấy được token
    micStream?.getTracks().forEach((track) => track.stop());
    throw new Error("Failed to get Scribe token. Check API Key or Endpoint.");
  }
  // connect to Scribe with balanced settings for accuracy and speed
  const connection = Scribe.connect({
    token: token,
    modelId: "scribe_v2_realtime",
    languageCode: languageCode, // Specify language for better recognition
    includeTimestamps: false,
    commitStrategy: CommitStrategy.VAD,
    vadSilenceThresholdSecs: 1.5, // Increased from 0.8s to give more time to read/speak
    vadThreshold: 0.6, // Slightly lower threshold to be more sensitive to speech
    minSpeechDurationMs: 200,
    minSilenceDurationMs: 200, // Increased slightly
    microphone: {
      echoCancellation: true, // noise cancellation
      noiseSuppression: true, // noise reduction
      autoGainControl: true, // automatic gain control
    },
  });

  console.log("🎤 Connected to Scribe - fresh session started");

  // track previous partial text to avoid unnecessary updates
  let lastPartialText = "";
  // minimum text length to consider as valid speech (filter noise)
  const MIN_TEXT_LENGTH = 3;

  // Flag to prevent callbacks after stop
  let isStopped = false;

  // when session started
  connection.on(RealtimeEvents.SESSION_STARTED, () => {
    if (isStopped) return; // Ignore if already stopped
    console.log("🆕 Session started");
    lastPartialText = "";
  });

  // Helper to check if text is likely real speech (not hallucination)
  const isValidSpeech = (text: string): boolean => {
    if (!text || text.length < MIN_TEXT_LENGTH) return false;
    // Must contain at least one letter (any language)
    const hasLetter = /\p{L}/u.test(text);
    if (!hasLetter) return false;

    // Filter common ElevenLabs Scribe hallucination patterns (Vietnamese)
    const hallucinationPatterns = [
      /cảm ơn.*xem video/i,
      /cảm ơn bạn đã xem/i,
      /xin chào.*video/i,
      /cuộc sống.*hạnh phúc/i,
      /đã có một cuộc/i,
      /cô ấy đã/i,
      /họ có thể là/i,
      /chúng tôi đã có/i,
      /những người bạn/i,
      /sau khi kết hôn/i,
      /trong những ngày qua/i,
      /trợ lý ảo/i,
      /tôi là tomo/i,
      /cuộc trò chuyện/i,
      /đăng ký kênh/i,
      /subscribe/i,
      /like.*share/i,
      /bình luận bên dưới/i,
      /hẹn gặp lại/i,
    ];

    for (const pattern of hallucinationPatterns) {
      if (pattern.test(text)) {
        console.log(
          "⚠️ Detected hallucination pattern:",
          text.substring(0, 50) + "..."
        );
        return false;
      }
    }

    // Filter too long text
    const words = text.split(/\s+/);
    if (words.length > 15) {
      console.log(
        "⚠️ Text too long, possible hallucination:",
        text.substring(0, 50) + "..."
      );
      return false;
    }
    return true;
  };

  // when partial transcript received
  connection.on(RealtimeEvents.PARTIAL_TRANSCRIPT, (data) => {
    console.log("🔵 PARTIAL_TRANSCRIPT event received:", data);
    if (isStopped) {
      console.log("🔴 isStopped=true, ignoring partial after stop");
      return;
    }

    const trimmedText = data.text?.trim() || "";
    console.log(
      "🔵 trimmedText:",
      trimmedText,
      "lastPartialText:",
      lastPartialText
    );

    if (!trimmedText) {
      console.log("🔴 trimmedText is empty, ignoring");
      return;
    }

    // only trigger callback if text actually changed
    if (trimmedText !== lastPartialText) {
      lastPartialText = trimmedText;
      console.log("🟢 Calling onTranscript with:", trimmedText);
      onTranscript(trimmedText);
    } else {
      console.log("🟡 Text unchanged, skipping callback");
    }
  });

  // when final transcript received (a segment is committed)
  connection.on(RealtimeEvents.COMMITTED_TRANSCRIPT, (data) => {
    if (isStopped) return; // Ignore if already stopped

    const trimmedText = data.text?.trim() || "";

    // Filter out noise and hallucinations
    if (!isValidSpeech(trimmedText)) {
      console.log(
        "⚠️ Ignoring invalid committed text (possible noise/hallucination):",
        trimmedText
      );
      return;
    }

    console.log("✅ COMMITTED_TRANSCRIPT received:", trimmedText);
    lastPartialText = ""; // reset partial for next utterance
    // Send current text as final (no accumulation)
    onFinal(trimmedText);
    console.log("📝 Final transcript: ", trimmedText);
  });

  // when error
  connection.on(RealtimeEvents.ERROR, (error) => {
    if (isStopped) return; // Ignore errors after stop
    console.log("❌ Scribe error: ", error);
  });

  return {
    stop: () => {
      if (isStopped) return; // Already stopped
      isStopped = true;

      if (micStream) {
        micStream.getTracks().forEach((track) => track.stop());
        micStream = null;
      }

      console.log("🛑 Stopping Scribe session");
      setTimeout(() => {
        try {
          connection.close();
          console.log("🔌 WebSocket connection closed");
        } catch (err) {
          // Ignore - connection might already be closed
          console.warn("Error closing Scribe connection:", err);
        }
      }, 100);
    },
    // Expose reset function to clear text state from outside
    reset: () => {
      console.log("🔄 Resetting text state");
      lastPartialText = "";
    },
  };
};

/**
 * WebSocket TTS Streamer
 */
export class WebSocketTTSStreamer {
  private ws: WebSocket | null = null;
  private audioContext: AudioContext | null = null;
  private audioQueue: AudioBuffer[] = [];
  private isPlaying: boolean = false;
  private voiceId: string = "";

  constructor(voiceId: string = "pNInz6obpgDQGcFmaJgB") {
    this.voiceId = voiceId;
  }

  // connect to TTS WebSocket
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const wsUrl = `wss://api.elevenlabs.io/v1/text-to-speech/${this.voiceId}/stream-input?model_id=eleven_flash_v2_5&output_format=pcm_24000`;

      this.ws = new WebSocket(wsUrl);

      this.audioContext = new AudioContext({ sampleRate: 24000 });

      // when connection opened
      this.ws.onopen = () => {
        this.ws?.send(
          JSON.stringify({
            text: " ",
            xi_api_key: API_KEY,
            voice_settings: {
              stability: 0.5,
              similarity_boost: 0.75,
            },
          })
        );
        console.log("🔊 TTS WebSocket connected");
        resolve();
      };

      // when message received
      this.ws.onmessage = async (event) => {
        console.log("📥 Raw message:", event.data.slice(0, 200));
        const data = JSON.parse(event.data);
        if (data.audio) {
          // Decode base64 audio và play
          const audioData = Uint8Array.from(atob(data.audio), (c) =>
            c.charCodeAt(0)
          );
          await this.playAudioChunk(audioData);
        }

        if (data.isFinal) {
          console.log("✅ Audio stream finished");
          this.onFinishCallback?.();
        }
      };

      // when error
      this.ws.onerror = (error) => {
        console.error("TTS WebSocket error:", error);
        reject(error);
      };

      // when connection closed
      this.ws.onclose = () => {
        console.log("🔊 TTS WebSocket closed");
      };
    });
  }

  private onFinishCallback: (() => void) | null = null;

  set onFinish(callback: () => void) {
    this.onFinishCallback = callback;
  }

  finish(): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ text: "" })); // Empty = flush
    }
  }

  close(): void {
    this.ws?.close();
    this.audioContext?.close();
  }

  sendTextChunk(text: string): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ text }));
    } else {
      console.log("❌ WebSocket not open, state:", this.ws?.readyState);
    }
  }

  // play audio chunk
  private async playAudioChunk(audioData: Uint8Array): Promise<void> {
    if (!this.audioContext) return;
    // Convert PCM to AudioBuffer
    const floatData = new Float32Array(audioData.length / 2);
    const dataView = new DataView(audioData.buffer);
    for (let i = 0; i < floatData.length; i++) {
      const int16 = dataView.getInt16(i * 2, true);
      floatData[i] = int16 / 32768;
    }
    const audioBuffer = this.audioContext.createBuffer(
      1,
      floatData.length,
      24000
    );
    audioBuffer.copyToChannel(floatData, 0);
    // Queue và play
    this.audioQueue.push(audioBuffer);
    this.playNextInQueue();
  }

  // play next audio in queue
  private playNextInQueue(): void {
    if (this.isPlaying || this.audioQueue.length === 0 || !this.audioContext)
      return;
    this.isPlaying = true;
    const buffer = this.audioQueue.shift()!;
    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audioContext.destination);
    source.onended = () => {
      this.isPlaying = false;
      this.playNextInQueue();
    };
    source.start();
  }
}
