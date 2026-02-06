import type { AvatarConfig } from "../types/AvatarTypes";

export const DEFAULT_AVATAR_CONFIG: Partial<AvatarConfig> = {
  greetingCoolDowns: 30000,
  listeningTimeOutMs: 15000,
  thinkingMinDurationMs: 500,
  useSessionTracking: true,
  multiPersonMode: "single",
  faceDetection: {
    maxFaces: 5,
    minConfidence: 0.5,
  },
};

export function mergeAvatarConfig(
  customConfig?: Partial<AvatarConfig>
): AvatarConfig {
  return {
    greetingCoolDowns: DEFAULT_AVATAR_CONFIG.greetingCoolDowns ?? 5000,
    listeningTimeOutMs: DEFAULT_AVATAR_CONFIG.listeningTimeOutMs ?? 5000,
    thinkingMinDurationMs: DEFAULT_AVATAR_CONFIG.thinkingMinDurationMs ?? 500,
    useSessionTracking: DEFAULT_AVATAR_CONFIG.useSessionTracking ?? true,
    multiPersonMode: DEFAULT_AVATAR_CONFIG.multiPersonMode ?? "single",
    ...customConfig,
    faceDetection: {
      maxFaces:
        customConfig?.faceDetection?.maxFaces ??
        DEFAULT_AVATAR_CONFIG.faceDetection?.maxFaces ??
        1,
      minConfidence:
        customConfig?.faceDetection?.minConfidence ??
        DEFAULT_AVATAR_CONFIG.faceDetection?.minConfidence ??
        0.5,
    },
  };
}
