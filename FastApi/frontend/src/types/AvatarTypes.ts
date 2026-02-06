//   Avatar state
export const AvatarState = {
  IDLE: "idle",
  TALKING: "talking",
  LISTENING: "listening",
  THINKING: "thinking",
  SPEAKING: "speaking",
  GREETING: "greeting",
} as const;

//   Avatar state type
export type AvatarStateType = (typeof AvatarState)[keyof typeof AvatarState];

//   Avatar config
export interface AvatarConfig {
  greetingCoolDowns: number;
  listeningTimeOutMs: number;
  thinkingMinDurationMs: number;
  useSessionTracking: boolean;
  multiPersonMode: "single" | "multiple";
  faceDetection: {
    maxFaces: number;
    minConfidence: number;
  };
}

//   Session info
export interface SessionInfo {
  faceId: string;
  lastGreetedAt: number;
  interactionCount: number;
}

//   Avatar flow event
export type AvatarFlowEvent =
  | { type: "FACE_DETECTED"; faceId: string }
  | { type: "FACE_LOST" }
  | { type: "GREETING_COMPLETE" }
  | { type: "USER_SPEECH_DETECTED"; text: string }
  | { type: "USER_SPEECH_FINAL"; text: string }
  | { type: "AI_RESPONSE_RECEIVED"; text: string; category?: string }
  | { type: "TTS_COMPLETE" }
  | { type: "LISTENING_TIMEOUT" }
  | { type: "USER_INTERRUPT" };

//   Avatar interactive state
export interface AvatarInteractiveState {
  currentState: AvatarStateType;
  hasFace: boolean;
  isInCooldown: boolean;
  currentTranscript: string;
  currentResponse: string;
  currentSession: SessionInfo | null;
  isLoadingResponse: boolean;
  error: string | null;
  isContinuousListening: boolean;
}
