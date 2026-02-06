import { useRef, useEffect, useState } from "react";
import { FaceMesh } from "@mediapipe/face_mesh";
import type { Results as FaceMeshResults } from "@mediapipe/face_mesh";
import {
  processRealtimeTracking,
  resetRealtimeTracking,
} from "../helper/detectionface";
import {
  getFaceBoundingBoxFromLandmarks,
  FACEMESH_LANDMARKS,
} from "../helper/faceAlignment";

const AvatarDetect = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const faceMeshRef = useRef<FaceMesh | null>(null);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [stabilityProgress, setStabilityProgress] = useState(0);
  const [trackingMode, setTrackingMode] = useState<"single" | "multi" | "none">(
    "none"
  );
  const currentLandmarksRef = useRef<FaceMeshResults | null>(null);

  // Initialize MediaPipe FaceMesh
  useEffect(() => {
    const initFaceMesh = async () => {
      const faceMesh = new FaceMesh({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`;
        },
      });

      faceMesh.setOptions({
        maxNumFaces: 1,
        refineLandmarks: true,
        minDetectionConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });

      faceMesh.onResults((results: FaceMeshResults) => {
        currentLandmarksRef.current = results;
      });

      await faceMesh.initialize();
      faceMeshRef.current = faceMesh;
      setIsModelLoaded(true);
      console.log("MediaPipe FaceMesh loaded successfully.");
    };

    initFaceMesh();

    return () => {
      resetRealtimeTracking();
      if (faceMeshRef.current) {
        faceMeshRef.current.close();
      }
    };
  }, []);

  // Setup camera
  useEffect(() => {
    if (isModelLoaded) {
      const setupCamera = async () => {
        if (videoRef.current) {
          const video = videoRef.current;
          try {
            const stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: "user", width: 640, height: 480 },
            });
            video.srcObject = stream;
            await new Promise((resolve) => {
              video.onloadedmetadata = () => resolve(video);
            });
            video.play();
          } catch (err) {
            console.error("Error accessing camera: ", err);
          }
        }
      };
      setupCamera();
    }
  }, [isModelLoaded]);

  // Detection loop - REALTIME
  useEffect(() => {
    if (!isModelLoaded || !videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    let animationId: number;

    const detectFace = async () => {
      if (video.readyState === video.HAVE_ENOUGH_DATA && faceMeshRef.current) {
        const videoWidth = video.videoWidth;
        const videoHeight = video.videoHeight;
        canvas.width = videoWidth;
        canvas.height = videoHeight;

        // Send frame to MediaPipe
        await faceMeshRef.current.send({ image: video });

        if (context) {
          context.clearRect(0, 0, videoWidth, videoHeight);
          context.drawImage(video, 0, 0, videoWidth, videoHeight);

          const results = currentLandmarksRef.current;

          if (
            results?.multiFaceLandmarks &&
            results.multiFaceLandmarks.length > 0
          ) {
            // Process realtime tracking
            const trackingResult = await processRealtimeTracking(
              video,
              results.multiFaceLandmarks
            );

            setStabilityProgress(trackingResult.stabilityProgress);
            setTrackingMode(trackingResult.mode);

            // Draw all detected faces
            results.multiFaceLandmarks.forEach((landmarks, _index) => {
              const bbox = getFaceBoundingBoxFromLandmarks(
                landmarks,
                videoWidth,
                videoHeight
              );
              if (bbox) {
                const isTarget =
                  trackingResult.targetFace?.landmarks === landmarks;

                // Draw bounding box
                context.strokeStyle = isTarget ? "#00ff00" : "#888888";
                context.lineWidth = isTarget ? 3 : 1;
                context.strokeRect(bbox.x, bbox.y, bbox.width, bbox.height);

                if (isTarget) {
                  // Draw key landmarks for target face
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
                      2 * Math.PI
                    );
                    context.fill();
                  }

                  // Draw stability progress bar
                  const barWidth = bbox.width;
                  const barHeight = 8;
                  const barX = bbox.x;
                  const barY = bbox.y + bbox.height + 5;

                  // Background
                  context.fillStyle = "rgba(0, 0, 0, 0.5)";
                  context.fillRect(barX, barY, barWidth, barHeight);

                  // Progress
                  const progressColor =
                    trackingResult.stabilityProgress >= 100
                      ? "#00ff00"
                      : "#ffff00";
                  context.fillStyle = progressColor;
                  context.fillRect(
                    barX,
                    barY,
                    barWidth * (trackingResult.stabilityProgress / 100),
                    barHeight
                  );

                  // Status text
                  context.fillStyle = "#ffffff";
                  context.font = "12px Arial";
                  const statusText =
                    trackingResult.stabilityProgress >= 100
                      ? "✓ Identified"
                      : `Scanning... ${Math.round(
                          trackingResult.stabilityProgress
                        )}%`;
                  context.fillText(statusText, barX, barY + barHeight + 14);
                }
              }
            });

            // Show mode indicator
            if (trackingResult.mode === "multi") {
              context.fillStyle = "rgba(255, 165, 0, 0.8)";
              context.font = "14px Arial";
              context.fillText(
                `Multi-face mode (${results.multiFaceLandmarks.length} faces)`,
                10,
                25
              );
            }
          } else {
            // No face detected
            setStabilityProgress(0);
            setTrackingMode("none");
            context.fillStyle = "rgba(255, 0, 0, 0.7)";
            context.font = "20px Arial";
            context.fillText("No face detected", 20, 40);
          }
        }
      }

      animationId = requestAnimationFrame(detectFace);
    };

    video.onloadeddata = () => {
      detectFace();
    };

    return () => {
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
    };
  }, [isModelLoaded]);

  return (
    <div style={{ position: "relative", width: "640px", height: "480px" }}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{ width: "100%", height: "100%", position: "absolute" }}
      ></video>
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height: "100%", position: "absolute" }}
      ></canvas>

      {!isModelLoaded && (
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            backgroundColor: "rgba(0, 0, 0, 0.7)",
            color: "white",
            padding: "20px",
            borderRadius: "8px",
            fontSize: "18px",
          }}
        >
          Loading FaceMesh model...
        </div>
      )}

      {notification && (
        <div
          style={{
            position: "absolute",
            top: "20px",
            left: "50%",
            transform: "translateX(-50%)",
            backgroundColor: "#ff6b6b",
            color: "white",
            padding: "12px 24px",
            borderRadius: "8px",
            zIndex: 1000,
            fontWeight: "bold",
            fontSize: "16px",
          }}
        >
          {notification}
        </div>
      )}

      {/* Stability indicator */}
      <div
        style={{
          position: "absolute",
          bottom: "10px",
          left: "10px",
          backgroundColor: "rgba(0, 0, 0, 0.7)",
          color: "white",
          padding: "8px 12px",
          borderRadius: "6px",
          fontSize: "12px",
        }}
      >
        Mode: {trackingMode} | Stability: {Math.round(stabilityProgress)}%
      </div>
    </div>
  );
};

export default AvatarDetect;
