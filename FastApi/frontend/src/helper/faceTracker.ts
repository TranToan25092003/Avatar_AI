export interface FaceInfo {
  centroid: { x: number; y: number };
  area: number;
  centerScore: number;
  qualityScore: number;
  landmarks: Array<{ x: number; y: number; z?: number; presence?: number }>;
  score: number;
}

export interface TrackedFace {
  id: string;
  centroid: { x: number; y: number };
  stableStartTime: number | null;
  stableStartCentroid: { x: number; y: number } | null;
}

export interface TrackingResult {
  targetFace: FaceInfo | null;
  stabilityProgress: number; // 0-100
  mode: "single" | "multi" | "none";
  isNewFace: boolean;
}

export class FaceTracker {
  // === SETTINGS ===
  private STABILITY_THRESHOLD = 0.25;
  private STABILITY_DURATION = 2000;
  private ABSENCE_TIMEOUT = 1000;

  // === STATE ===
  private trackedFace: TrackedFace | null = null;
  private lastSeenTime: number = 0;

  constructor() {
    this.reset();
  }

  processFrame(
    multiFaceLandmarks: Array<
      Array<{ x: number; y: number; z?: number; presence?: number }>
    >,
    videoWidth: number,
    videoHeight: number,
  ): TrackingResult {
    const now = Date.now();

    if (!multiFaceLandmarks || multiFaceLandmarks.length === 0) {
      // Check absence timeout
      if (this.trackedFace && now - this.lastSeenTime > this.ABSENCE_TIMEOUT) {
        this.reset();
      }
      return {
        targetFace: null,
        stabilityProgress: 0,
        mode: "none",
        isNewFace: false,
      };
    }

    this.lastSeenTime = now;

    // Tính FaceInfo cho tất cả faces
    const faces = this.calculateFaceInfos(
      multiFaceLandmarks,
      videoWidth,
      videoHeight,
    );
    const mode = faces.length === 1 ? "single" : "multi";

    // Chọn face target
    const targetFace = this.selectTargetFace(faces, mode);
    if (!targetFace) {
      return {
        targetFace: null,
        stabilityProgress: 0,
        mode,
        isNewFace: false,
      };
    }

    // Tracking logic
    let isNewFace = false;

    if (!this.trackedFace) {
      // Bắt đầu track face mới
      this.trackedFace = {
        id: this.generateId(),
        centroid: { ...targetFace.centroid },
        stableStartTime: now,
        stableStartCentroid: { ...targetFace.centroid },
      };
      isNewFace = true;
    } else {
      const distance = this.calculateDistance(
        targetFace.centroid,
        this.trackedFace.centroid,
      );

      if (distance > this.STABILITY_THRESHOLD * 2) {
        // Face di chuyển quá nhiều, có thể là người khác trong multi-face mode
        if (mode === "multi") {
          this.trackedFace = {
            id: this.generateId(),
            centroid: { ...targetFace.centroid },
            stableStartTime: now,
            stableStartCentroid: { ...targetFace.centroid },
          };
          isNewFace = true;
        }
      }

      // Update centroid
      this.trackedFace.centroid = { ...targetFace.centroid };

      // Stability tracking - so sánh với vị trí LÚC BẮT ĐẦU stable
      if (this.trackedFace.stableStartCentroid) {
        const distanceFromStart = this.calculateDistance(
          targetFace.centroid,
          this.trackedFace.stableStartCentroid,
        );

        if (distanceFromStart > this.STABILITY_THRESHOLD) {
          // Face đã di chuyển quá xa từ vị trí stable ban đầu → reset timer
          this.trackedFace.stableStartTime = now;
          this.trackedFace.stableStartCentroid = { ...targetFace.centroid };
        }
        // else: vẫn trong vùng stable, giữ nguyên timer
      } else {
        // Chưa có stable centroid → set lại
        this.trackedFace.stableStartTime = now;
        this.trackedFace.stableStartCentroid = { ...targetFace.centroid };
      }
    }

    // Tính stability progress
    let stabilityProgress = 0;
    if (this.trackedFace?.stableStartTime) {
      const stableDuration = now - this.trackedFace.stableStartTime;
      stabilityProgress = Math.min(
        100,
        (stableDuration / this.STABILITY_DURATION) * 100,
      );
    }

    return {
      targetFace,
      stabilityProgress,
      mode,
      isNewFace,
    };
  }

  /**
   * Tính FaceInfo cho tất cả faces được phát hiện
   */
  private calculateFaceInfos(
    multiFaceLandmarks: Array<
      Array<{ x: number; y: number; z?: number; presence?: number }>
    >,
    _videoWidth: number,
    _videoHeight: number,
  ): FaceInfo[] {
    return multiFaceLandmarks.map((landmarks) => {
      // Tính bounding box
      const xs = landmarks.map((l) => l.x);
      const ys = landmarks.map((l) => l.y);
      const xMin = Math.min(...xs);
      const xMax = Math.max(...xs);
      const yMin = Math.min(...ys);
      const yMax = Math.max(...ys);

      const width = xMax - xMin;
      const height = yMax - yMin;

      // Centroid (normalized 0-1)
      const centroid = {
        x: (xMin + xMax) / 2,
        y: (yMin + yMax) / 2,
      };

      // Area (normalized)
      const area = width * height;

      // Center score (distance from center, inverted so closer = higher)
      const distanceToCenter = Math.sqrt(
        Math.pow(centroid.x - 0.5, 2) + Math.pow(centroid.y - 0.5, 2),
      );
      const maxDistance = Math.sqrt(0.5 * 0.5 + 0.5 * 0.5); // ~0.707
      const centerScore = 1 - distanceToCenter / maxDistance;

      // Quality score (presence of landmarks)
      const qualityScore =
        landmarks.filter(
          (l: any) => l.presence === undefined || l.presence > 0.5,
        ).length / landmarks.length;

      const score = 0.7 * area + 0.2 * centerScore + 0.1 * qualityScore;

      return {
        centroid,
        area,
        centerScore,
        qualityScore,
        landmarks,
        score,
      };
    });
  }

  private selectTargetFace(
    faces: FaceInfo[],
    mode: "single" | "multi",
  ): FaceInfo | null {
    if (faces.length === 0) return null;

    if (mode === "single") {
      // Single mode: chỉ có 1 face, không cần so sánh
      return faces[0];
    }

    // Multi mode: chọn face có score cao nhất
    let bestFace = faces[0];
    for (const face of faces) {
      if (face.score > bestFace.score) {
        bestFace = face;
      }
    }

    return bestFace;
  }

  /**
   * Tính khoảng cách giữa 2 điểm (normalized)
   */
  private calculateDistance(
    p1: { x: number; y: number },
    p2: { x: number; y: number },
  ): number {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
  }

  reset(): void {
    this.trackedFace = null;
    this.lastSeenTime = 0;
  }

  private generateId(): string {
    return `face_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Lấy thông tin tracking hiện tại (for debugging)
   */
  getTrackingState(): {
    isTracking: boolean;
    faceId: string | null;
  } {
    return {
      isTracking: this.trackedFace !== null,
      faceId: this.trackedFace?.id ?? null,
    };
  }
}

// Singleton instance for global use
let globalTracker: FaceTracker | null = null;

export function getFaceTracker(): FaceTracker {
  if (!globalTracker) {
    globalTracker = new FaceTracker();
  }
  return globalTracker;
}

export function resetGlobalTracker(): void {
  if (globalTracker) {
    globalTracker.reset();
  }
  globalTracker = null;
}
