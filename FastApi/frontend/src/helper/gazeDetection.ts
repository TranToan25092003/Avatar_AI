/**
 * Gaze Detection Utility
 * Estimates head pose (yaw, pitch) using FaceMesh landmarks
 * to determine if user is looking at the screen.
 */

// Key landmark indices for head pose estimation
// Reference: https://github.com/google/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model_uv_visualization.png
const LANDMARKS = {
  noseTip: 1,
  leftFaceEdge: 234,
  rightFaceEdge: 454,
  forehead: 10,
  chin: 152,
  leftEyeInner: 133,
  rightEyeInner: 362,
};

// Thresholds for "looking straight"
const YAW_THRESHOLD = 0.25; // Max left/right rotation
const PITCH_THRESHOLD = 0.3; // Max up/down rotation

export interface HeadPose {
  yaw: number; // Left/Right rotation (-1 to 1, negative = looking left)
  pitch: number; // Up/Down rotation (-1 to 1, negative = looking up)
  isLookingStraight: boolean;
}

/**
 * Estimate head pose from FaceMesh landmarks
 * @param landmarks - Array of 468 FaceMesh landmarks with x, y, z coordinates (normalized 0-1)
 * @returns HeadPose with yaw, pitch, and isLookingStraight flag
 */
export function estimateHeadPose(
  landmarks: Array<{ x: number; y: number; z?: number }>,
): HeadPose {
  if (!landmarks || landmarks.length < 468) {
    return { yaw: 0, pitch: 0, isLookingStraight: false };
  }

  // Get key landmarks
  const noseTip = landmarks[LANDMARKS.noseTip];
  const leftEdge = landmarks[LANDMARKS.leftFaceEdge];
  const rightEdge = landmarks[LANDMARKS.rightFaceEdge];
  const forehead = landmarks[LANDMARKS.forehead];
  const chin = landmarks[LANDMARKS.chin];

  // Calculate YAW (left/right rotation)
  // Compare nose position relative to face edges
  // If nose is centered between edges, yaw ≈ 0
  const faceWidth = Math.abs(rightEdge.x - leftEdge.x);
  const faceCenterX = (leftEdge.x + rightEdge.x) / 2;
  const noseOffsetX = noseTip.x - faceCenterX;
  const yaw = faceWidth > 0 ? (noseOffsetX / faceWidth) * 2 : 0;

  // Calculate PITCH (up/down rotation)
  // Compare nose position relative to forehead and chin
  const faceHeight = Math.abs(chin.y - forehead.y);
  const faceCenterY = (forehead.y + chin.y) / 2;
  const noseOffsetY = noseTip.y - faceCenterY;
  // Adjust for typical nose position (slightly below center)
  const normalizedNoseOffsetY = noseOffsetY - faceHeight * 0.1;
  const pitch = faceHeight > 0 ? (normalizedNoseOffsetY / faceHeight) * 2 : 0;

  // Determine if looking straight at screen
  const isLookingStraight =
    Math.abs(yaw) < YAW_THRESHOLD && Math.abs(pitch) < PITCH_THRESHOLD;

  return { yaw, pitch, isLookingStraight };
}

/**
 * Get a human-readable gaze direction description
 */
export function getGazeDirection(pose: HeadPose): string {
  if (pose.isLookingStraight) return "Đang nhìn màn hình";

  const directions: string[] = [];

  if (pose.yaw < -YAW_THRESHOLD) directions.push("nhìn trái");
  else if (pose.yaw > YAW_THRESHOLD) directions.push("nhìn phải");

  if (pose.pitch < -PITCH_THRESHOLD) directions.push("nhìn lên");
  else if (pose.pitch > PITCH_THRESHOLD) directions.push("nhìn xuống");

  return directions.length > 0
    ? `Đang ${directions.join(", ")}`
    : "Đang nhìn màn hình";
}
