import idleVideo from "../assets/video/idle.mp4";
import listeningVideo from "../assets/video/listening.mp4";
import speakingVideo from "../assets/video/speaking.mp4";
import thinkingVideo from "../assets/video/memory.mp4";
import welcomeVideo from "../assets/video/greetting.mp4";

/**
 * Video States for Speaking Avatar
 */
export const VideoState = {
  IDLE: "idle",
  LISTENING: "listening",
  THINKING: "thinking",
  SPEAKING: "speaking",
  GREETING: "greeting",
} as const;

export type VideoState = (typeof VideoState)[keyof typeof VideoState];

export interface VideoMeta {
  video: string;
  description: string;
  state: VideoState;
  loop: boolean;
}

const createVideoUrl = (url: string) => {
  return new URL(url, import.meta.url).href;
};

// Video URLs
const idleVideoUrl = createVideoUrl(idleVideo);
const listeningVideoUrl = createVideoUrl(listeningVideo);
const speakingVideoUrl = createVideoUrl(speakingVideo);
const thinkingVideoUrl = createVideoUrl(thinkingVideo);
const welcomeVideoUrl = createVideoUrl(welcomeVideo);

/**
 * Get idle video (used for IDLE state)
 */
export const getIdleVideo = (): VideoMeta => {
  return {
    video: idleVideoUrl,
    description: "Idle video loop",
    state: VideoState.IDLE,
    loop: true,
  };
};

/**
 * Get listening video
 */
export const getListeningVideo = (): VideoMeta => {
  return {
    video: listeningVideoUrl,
    description: "Listening video loop",
    state: VideoState.LISTENING,
    loop: true,
  };
};

/**
 * Get thinking video
 */
export const getThinkingVideo = (): VideoMeta => {
  return {
    video: thinkingVideoUrl,
    description: "Thinking video loop",
    state: VideoState.THINKING,
    loop: true,
  };
};

export const getSpeakingVideo = (): VideoMeta => {
  return {
    video: speakingVideoUrl,
    description: "Speaking video loop",
    state: VideoState.SPEAKING,
    loop: true,
  };
};

export const getGreetingVideo = (): VideoMeta => {
  return {
    video: welcomeVideoUrl,
    description: "Greeting video when person detected",
    state: VideoState.GREETING,
    loop: false,
  };
};

export const getVideoByState = (state: VideoState): VideoMeta => {
  switch (state) {
    case VideoState.IDLE:
      return getIdleVideo();
    case VideoState.LISTENING:
      return getListeningVideo();
    case VideoState.SPEAKING:
      return getSpeakingVideo();
    case VideoState.GREETING:
      return getGreetingVideo();
    case VideoState.THINKING:
      return getThinkingVideo();
    default:
      return getIdleVideo();
  }
};
