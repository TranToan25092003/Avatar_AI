import { useRef, useEffect, useState, useCallback } from "react";
import { FaceMesh } from "@mediapipe/face_mesh";
import type { Results as FaceMeshResults } from "@mediapipe/face_mesh";
import {
  processRealtimeTracking,
  resetRealtimeTracking,
  type RealtimeTrackingResult,
} from "../helper/detectionface";
import {
  getFaceBoundingBoxFromLandmarks,
  FACEMESH_LANDMARKS,
} from "../helper/faceAlignment";
import { estimateHeadPose, type HeadPose } from "../helper/gazeDetection";

export interface FaceDetectionOptions {
  maxFaces?: number;
  minDetectionConfidence?: number;
  minTrackingConfidence?: number;
  videoWidth?: number;
  videoHeight?: number;
  drawLandmarks?: boolean;
  drawBoundingBox?: boolean;
  drawStabilityBar?: boolean;
}

export interface FaceDetectionState {
  isModelLoaded: boolean;
  isDetecting: boolean;
  stabilityProgress: number;
  trackingMode: "single" | "multi" | "none";
  notification: string | null;
  currentLandmarks: FaceMeshResults | null;
  lastTrackingResult: RealtimeTrackingResult | null;
  isLookingStraight: boolean;
  headPose: HeadPose | null;
}

export interface UseFaceDetectionReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  state: FaceDetectionState;
  startDetection: () => void;
  stopDetection: () => void;
  resetTracking: () => void;
}

const DEFAULT_OPTIONS: FaceDetectionOptions = {
  maxFaces: 1,
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5,
  videoWidth: 640,
  videoHeight: 480,
  drawLandmarks: true,
  drawBoundingBox: true,
  drawStabilityBar: true,
};

export function useFaceDetection(
  options: FaceDetectionOptions = {},
): UseFaceDetectionReturn {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceMeshRef = useRef<FaceMesh | null>(null);
  const animationIdRef = useRef<number | null>(null);
  const currentLandmarksRef = useRef<FaceMeshResults | null>(null);

  const THROTTLE_MS = 100;
  const lastLandmarkUpdateRef = useRef<number>(0);
  const lastStateUpdateRef = useRef<number>(0);
  const lastInferenceRef = useRef<number>(0);
  const INFERENCE_THROTTLE_MS = 66;

  const [state, setState] = useState<FaceDetectionState>({
    isModelLoaded: false,
    isDetecting: false,
    stabilityProgress: 0,
    trackingMode: "none",
    notification: null,
    currentLandmarks: null,
    lastTrackingResult: null,
    isLookingStraight: false,
    headPose: null,
  });

  // Initialize MediaPipe FaceMesh
  useEffect(() => {
    const initFaceMesh = async () => {
      const faceMesh = new FaceMesh({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`;
        },
      });

      faceMesh.setOptions({
        maxNumFaces: opts.maxFaces!,
        refineLandmarks: false, // Tắt để giảm inference time (~30% faster)
        minDetectionConfidence: opts.minDetectionConfidence!,
        minTrackingConfidence: opts.minTrackingConfidence!,
      });

      faceMesh.onResults((results: FaceMeshResults) => {
        currentLandmarksRef.current = results;
        const now = Date.now();
        if (now - lastLandmarkUpdateRef.current >= THROTTLE_MS) {
          lastLandmarkUpdateRef.current = now;
          setState((prev) => ({ ...prev, currentLandmarks: results }));
        }
      });

      await faceMesh.initialize();
      faceMeshRef.current = faceMesh;
      setState((prev) => ({ ...prev, isModelLoaded: true }));
      console.log("[useFaceDetection] MediaPipe FaceMesh loaded successfully.");
    };

    initFaceMesh();

    return () => {
      resetRealtimeTracking();
      if (faceMeshRef.current) {
        faceMeshRef.current.close();
      }
      if (animationIdRef.current) {
        cancelAnimationFrame(animationIdRef.current);
      }
    };
  }, [opts.maxFaces, opts.minDetectionConfidence, opts.minTrackingConfidence]);

  // Setup camera
  const setupCamera = useCallback(async () => {
    if (!videoRef.current) return false;

    const video = videoRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: opts.videoWidth,
          height: opts.videoHeight,
          frameRate: { ideal: 30 },
        },
      });
      video.srcObject = stream;
      await new Promise((resolve) => {
        video.onloadedmetadata = () => resolve(video);
      });
      video.play();
      return true;
    } catch (err) {
      console.error("[useFaceDetection] Error accessing camera:", err);
      return false;
    }
  }, [opts.videoWidth, opts.videoHeight]);

  // Draw face detection results
  const drawResults = useCallback(
    (
      context: CanvasRenderingContext2D,
      results: FaceMeshResults,
      trackingResult: RealtimeTrackingResult,
      videoWidth: number,
      videoHeight: number,
    ) => {
      results.multiFaceLandmarks.forEach((landmarks) => {
        const bbox = getFaceBoundingBoxFromLandmarks(
          landmarks,
          videoWidth,
          videoHeight,
        );
        if (!bbox) return;

        const isTarget = trackingResult.targetFace?.landmarks === landmarks;

        // Draw bounding box
        if (opts.drawBoundingBox) {
          context.strokeStyle = isTarget ? "#00ff00" : "#aaaaaa";
          context.lineWidth = isTarget ? 3 : 2;
          context.strokeRect(bbox.x, bbox.y, bbox.width, bbox.height);

          // Label for non-target faces
          if (!isTarget) {
            context.fillStyle = "rgba(170, 170, 170, 0.8)";
            context.font = "12px Arial";
            context.fillText("Khác", bbox.x, bbox.y - 5);
          }
        }

        if (isTarget) {
          // Draw key landmarks
          if (opts.drawLandmarks) {
            context.fillStyle = "#ff0000";
            const keyPoints = [
              FACEMESH_LANDMARKS.leftEye,
              FACEMESH_LANDMARKS.rightEye,
              FACEMESH_LANDMARKS.nose,
            ];
            for (const idx of keyPoints) {
              const lm = landmarks[idx];
              context.beginPath();
              context.arc(
                lm.x * videoWidth,
                lm.y * videoHeight,
                4,
                0,
                2 * Math.PI,
              );
              context.fill();
            }
          }

          // Draw stability progress bar
          if (opts.drawStabilityBar) {
            const barWidth = bbox.width;
            const barHeight = 8;
            const barX = bbox.x;
            const barY = bbox.y + bbox.height + 5;

            // Background
            context.fillStyle = "rgba(0, 0, 0, 0.5)";
            context.fillRect(barX, barY, barWidth, barHeight);

            // Progress
            const progressColor =
              trackingResult.stabilityProgress >= 100 ? "#00ff00" : "#ffff00";
            context.fillStyle = progressColor;
            context.fillRect(
              barX,
              barY,
              barWidth * (trackingResult.stabilityProgress / 100),
              barHeight,
            );

            // Status text
            context.fillStyle = "#ffffff";
            context.font = "12px Arial";
            const statusText =
              trackingResult.stabilityProgress >= 100
                ? "✓ Identified"
                : `Scanning... ${Math.round(
                    trackingResult.stabilityProgress,
                  )}%`;
            context.fillText(statusText, barX, barY + barHeight + 14);
          }
        }
      });

      // Multi-face mode indicator
      if (trackingResult.mode === "multi") {
        context.fillStyle = "rgba(255, 165, 0, 0.8)";
        context.font = "14px Arial";
        context.fillText(
          `Multi-face mode (${results.multiFaceLandmarks.length} faces)`,
          10,
          25,
        );
      }
    },
    [opts.drawBoundingBox, opts.drawLandmarks, opts.drawStabilityBar],
  );

  // Detection loop
  const detectFace = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas || !faceMeshRef.current) return;
    if (video.readyState !== video.HAVE_ENOUGH_DATA) {
      animationIdRef.current = requestAnimationFrame(detectFace);
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) return;

    const videoWidth = video.videoWidth;
    const videoHeight = video.videoHeight;
    canvas.width = videoWidth;
    canvas.height = videoHeight;

    // Send frame to MediaPipe
    const now = Date.now();
    if (now - lastInferenceRef.current >= INFERENCE_THROTTLE_MS) {
      lastInferenceRef.current = now;
      await faceMeshRef.current.send({ image: video });
    }

    context.clearRect(0, 0, videoWidth, videoHeight);
    context.drawImage(video, 0, 0, videoWidth, videoHeight);

    const results = currentLandmarksRef.current;

    if (results?.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
      // Process realtime tracking
      const trackingResult = await processRealtimeTracking(
        video,
        results.multiFaceLandmarks,
      );

      const now = Date.now();
      if (now - lastStateUpdateRef.current >= THROTTLE_MS) {
        lastStateUpdateRef.current = now;

        // Estimate head pose from target face landmarks
        const targetLandmarks = trackingResult.targetFace?.landmarks;
        const headPose = targetLandmarks
          ? estimateHeadPose(targetLandmarks)
          : null;

        setState((prev) => ({
          ...prev,
          stabilityProgress: trackingResult.stabilityProgress,
          trackingMode: trackingResult.mode,
          lastTrackingResult: trackingResult,
          isLookingStraight: headPose?.isLookingStraight ?? false,
          headPose: headPose,
        }));
      }

      // Draw results
      drawResults(context, results, trackingResult, videoWidth, videoHeight);

      // Handle different face detection
      if (trackingResult.isDifferentFace) {
        setState((prev) => ({
          ...prev,
          notification: "🔔 New person detected!",
        }));
        setTimeout(
          () => setState((prev) => ({ ...prev, notification: null })),
          3000,
        );
      }
    } else {
      // No face detected
      setState((prev) => ({
        ...prev,
        stabilityProgress: 0,
        trackingMode: "none",
        isLookingStraight: false,
        headPose: null,
      }));
      context.fillStyle = "rgba(255, 0, 0, 0.7)";
      context.font = "20px Arial";
      context.fillText("No face detected", 20, 40);
    }

    animationIdRef.current = requestAnimationFrame(detectFace);
  }, [drawResults]);

  // Start detection
  const startDetection = useCallback(async () => {
    console.log("start face detection ༼ つ ◕_◕ ༽");
    if (!state.isModelLoaded) {
      console.warn("[useFaceDetection] Model not loaded yet");
      return;
    }

    const cameraReady = await setupCamera();
    if (!cameraReady) return;

    setState((prev) => ({ ...prev, isDetecting: true }));
    detectFace();
    console.log("[useFaceDetection] Detection started");
  }, [state.isModelLoaded, setupCamera, detectFace]);

  // Stop detection
  const stopDetection = useCallback(() => {
    if (animationIdRef.current) {
      cancelAnimationFrame(animationIdRef.current);
      animationIdRef.current = null;
    }
    setState((prev) => ({ ...prev, isDetecting: false }));
    console.log("[useFaceDetection] Detection stopped");
  }, []);

  // Reset tracking
  const resetTracking = useCallback(() => {
    resetRealtimeTracking();
    setState((prev) => ({
      ...prev,
      stabilityProgress: 0,
      trackingMode: "none",
      notification: null,
      lastTrackingResult: null,
      isLookingStraight: false,
      headPose: null,
    }));
    console.log("[useFaceDetection] Tracking reset");
  }, []);

  return {
    videoRef,
    canvasRef,
    state,
    startDetection,
    stopDetection,
    resetTracking,
  };
}
