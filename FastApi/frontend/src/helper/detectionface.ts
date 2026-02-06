export const SIMILARITY_THRESHOLD = 0.6;

export function computeBoundingBox(
  landmarks: Array<{ x: number; y: number; z?: number; presence?: number }>,
  videoWidth: number,
  videoHeight: number,
): [number, number, number, number] | null {
  if (!landmarks || landmarks.length === 0) return null;

  const xs = landmarks.map((l) => l.x);
  const ys = landmarks.map((l) => l.y);

  let xMin = Math.min(...xs);
  let xMax = Math.max(...xs);
  let yMin = Math.min(...ys);
  let yMax = Math.max(...ys);

  // Pad a bit to cover full face
  const pad = 0.05;
  xMin = Math.max(0, xMin - pad);
  xMax = Math.min(1, xMax + pad);
  yMin = Math.max(0, yMin - pad);
  yMax = Math.min(1, yMax + pad);

  const widthNorm = xMax - xMin;
  const heightNorm = yMax - yMin;
  if (widthNorm <= 0 || heightNorm <= 0) return null;

  const boxX = xMin * videoWidth;
  const boxY = yMin * videoHeight;
  const boxWidth = widthNorm * videoWidth;
  const boxHeight = heightNorm * videoHeight;

  return [boxY, boxX, boxHeight, boxWidth];
}

export function detectClosestFace(
  multiFaceLandmarks: Array<any>,
  videoWidth: number,
  videoHeight: number,
): any | null {
  if (!multiFaceLandmarks || multiFaceLandmarks.length === 0) return null;

  let faces = multiFaceLandmarks;
  const first = multiFaceLandmarks[0];
  if (
    !Array.isArray(first) &&
    typeof first === "object" &&
    first !== null &&
    ("x" in first || "y" in first)
  ) {
    faces = [multiFaceLandmarks];
  }

  let closestFace = null;
  let maxScore = -1;

  for (const landmarks of faces) {
    const bbox = computeBoundingBox(landmarks, videoWidth, videoHeight);
    if (!bbox) continue;

    const [boxY, boxX, boxHeight, boxWidth] = bbox;
    const faceArea = boxWidth * boxHeight;

    // Calculate centroid of the face for proximity scoring
    const centroidX = boxX + boxWidth / 2;
    const centroidY = boxY + boxHeight / 2;

    // Assuming center of the video frame is the target for "closest"
    const videoCenterX = videoWidth / 2;
    const videoCenterY = videoHeight / 2;

    // Distance from center of the face to the center of the video frame
    const distanceToCenter = Math.sqrt(
      Math.pow(centroidX - videoCenterX, 2) +
        Math.pow(centroidY - videoCenterY, 2),
    );

    // Normalize distance: smaller distance means higher score
    const maxPossibleDistance = Math.sqrt(
      Math.pow(videoCenterX, 2) + Math.pow(videoCenterY, 2),
    );
    const normalizedDistanceScore = 1 - distanceToCenter / maxPossibleDistance;

    const qualityScore = Array.isArray(landmarks)
      ? landmarks.filter((l: any) => l.presence > 0.5).length / landmarks.length
      : 1;

    const score =
      0.5 * (faceArea / (videoWidth * videoHeight)) +
      0.3 * normalizedDistanceScore +
      0.2 * qualityScore;

    if (score > maxScore) {
      maxScore = score;
      closestFace = landmarks;
    }
  }

  return closestFace;
}

/**
 * Calculate cosine similarity between two embeddings
 */
export function calculateSimilarity(
  embedding1: number[],
  embedding2: number[],
): number {
  if (!embedding1 || !embedding2 || embedding1.length !== embedding2.length) {
    console.error("Invalid embeddings for similarity calculation.");
    return 0;
  }

  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;
  for (let i = 0; i < embedding1.length; i++) {
    dotProduct += embedding1[i] * embedding2[i];
    norm1 += embedding1[i] * embedding1[i];
    norm2 += embedding2[i] * embedding2[i];
  }
  const similarity = dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
  return similarity;
}

// ============================================================
// REALTIME TRACKING API
// ============================================================

import {
  getFaceTracker,
  resetGlobalTracker,
  type TrackingResult,
  type FaceInfo,
} from "./faceTracker";

export interface RealtimeTrackingResult {
  targetFace: FaceInfo | null;
  stabilityProgress: number;
  mode: "single" | "multi" | "none";
  isNewFace: boolean;
}

/**
 * Process face tracking in realtime mode
 * - Multi-face: selects based on score (0.5*Area + 0.3*Center + 0.2*Quality)
 * - Single-face: only needs stability
 */
export async function processRealtimeTracking(
  videoElement: HTMLVideoElement,
  multiFaceLandmarks: Array<
    Array<{ x: number; y: number; z?: number; presence?: number }>
  >,
): Promise<RealtimeTrackingResult> {
  const tracker = getFaceTracker();
  const videoWidth = videoElement.videoWidth;
  const videoHeight = videoElement.videoHeight;

  // Process frame through tracker
  const trackingResult: TrackingResult = tracker.processFrame(
    multiFaceLandmarks,
    videoWidth,
    videoHeight,
  );

  return {
    targetFace: trackingResult.targetFace,
    stabilityProgress: trackingResult.stabilityProgress,
    mode: trackingResult.mode,
    isNewFace: trackingResult.isNewFace,
  };
}

/**
 * Reset all face detection and tracking state
 */
export function resetRealtimeTracking(): void {
  resetGlobalTracker();
  console.log("[Realtime] All tracking state reset");
}

/**
 * Get the global FaceTracker instance
 */
export {
  getFaceTracker,
  type FaceInfo,
  type TrackingResult,
} from "./faceTracker";
