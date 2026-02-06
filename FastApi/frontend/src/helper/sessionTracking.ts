import type { SessionInfo } from "../types/AvatarTypes";

const sessionStorage = new Map<String, SessionInfo>();

let lastGreetingTime: number = 0;

/**
 * Record a greeting
 */
export const recordGreeting = (): void => {
  lastGreetingTime = Date.now();
};

/**
 * Check if the user has been greeted recently
 * @param cooldownMs cooldown in milliseconds
 * @returns boolean
 */
export const isInCooldownPeriod = (cooldownMs: number): boolean => {
  const now = Date.now();
  const elapsed = now - lastGreetingTime;
  const inCooldown = elapsed < cooldownMs;
  console.log(
    `⏱️ Cooldown check: elapsed=${elapsed}ms, cooldown=${cooldownMs}ms, inCooldown=${inCooldown}`
  );
  return inCooldown;
};

/**
 * Record a user session
 * @param faceId id of the user
 * @returns SessionInfo object
 */
export const recordUserSession = (faceId: string): SessionInfo => {
  const now = Date.now();

  const existingSession = sessionStorage.get(faceId); // get existing session

  // if existing session exists, update it
  if (existingSession) {
    const updated: SessionInfo = {
      ...existingSession,
      lastGreetedAt: now,
      interactionCount: existingSession.interactionCount + 1,
    };

    sessionStorage.set(faceId, updated);
    return updated;
  }

  const newSession: SessionInfo = {
    faceId,
    lastGreetedAt: now,
    interactionCount: 1,
  };

  sessionStorage.set(faceId, newSession);
  return newSession;
};

/**
 * Get session info
 * @param faceId id of the user
 * @returns SessionInfo object
 */
export const getSessionInfo = (faceId: string): SessionInfo | undefined => {
  return sessionStorage.get(faceId);
};

/**
 * Check if the user has been greeted recently
 * @param faceId id of the user
 * @param cooldownMs cooldown in milliseconds
 * @returns boolean
 */
export const isRecentlyGreeted = (
  faceId: string,
  cooldownMs: number
): boolean => {
  console.log("run isRecentlyGreeted");
  const session = getSessionInfo(faceId);
  if (!session) {
    return false;
  }
  return Date.now() - session.lastGreetedAt < cooldownMs;
};

/**
 * Clear expired sessions
 * @param expiryMs expiry time in milliseconds
 */
export const clearExpiredSessions = (expiryMs: number = 100000): void => {
  const now = Date.now();
  for (const [faceId, session] of sessionStorage.entries()) {
    if (now - session.lastGreetedAt > expiryMs) {
      sessionStorage.delete(faceId);
    }
  }
};

/**
 * Clear all sessions
 */
export const clearAllSessions = (): void => {
  sessionStorage.clear();
};

/**
 * Generate face id from face landmarks
 * @param landmarks face landmarks
 * @returns face id
 */
export function generateFaceId(landmarks?: any): string {
  if (!landmarks || !landmarks.length) {
    return "unknown-" + Date.now();
  }
  // Use several distinctive points: nose, left eye, right eye
  const nose = landmarks[30];
  const leftEye = landmarks[33];
  const rightEye = landmarks[263];
  if (!nose || !leftEye || !rightEye) {
    return "unknown-" + Date.now();
  }
  // Create hash from coordinates (round to avoid jitter)
  const hash = [
    Math.round(nose.x * 1000),
    Math.round(nose.y * 1000),
    Math.round(leftEye.x * 1000),
    Math.round(rightEye.x * 1000),
  ].join("-");

  return hash;
}
