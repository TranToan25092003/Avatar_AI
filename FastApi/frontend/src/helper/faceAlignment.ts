/**
 * Face Alignment Utility
 * Uses facial landmarks to align face to canonical position before embedding extraction.
 * This improves similarity consistency when face is tilted or rotated.
 */

// Standard ArcFace alignment points (for 112x112 image)
// These are the target positions for left eye, right eye, and nose tip
const ARCFACE_REFERENCE_POINTS = {
    leftEye: { x: 38.2946, y: 51.6963 },
    rightEye: { x: 73.5318, y: 51.5014 },
    nose: { x: 56.0252, y: 71.7366 },
};

// MediaPipe FaceMesh landmark indices
// https://github.com/google/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model_uv_visualization.png
const FACEMESH_LANDMARKS = {
    leftEye: 33,      // Left eye inner corner
    rightEye: 263,    // Right eye inner corner
    nose: 1,          // Nose tip
    leftEyeOuter: 133,
    rightEyeOuter: 362,
    leftMouth: 61,
    rightMouth: 291,
};

/**
 * Compute affine transformation matrix to align source points to target points
 */
function computeAffineTransform(
    srcPoints: { x: number; y: number }[],
    dstPoints: { x: number; y: number }[]
): number[][] {
    // Using 3 points to compute affine transform
    // [x']   [a b c] [x]
    // [y'] = [d e f] [y]
    //                [1]

    const src = srcPoints;
    const dst = dstPoints;

    // Build matrices for least squares solution
    // A * x = b
    const A = [
        [src[0].x, src[0].y, 1, 0, 0, 0],
        [0, 0, 0, src[0].x, src[0].y, 1],
        [src[1].x, src[1].y, 1, 0, 0, 0],
        [0, 0, 0, src[1].x, src[1].y, 1],
        [src[2].x, src[2].y, 1, 0, 0, 0],
        [0, 0, 0, src[2].x, src[2].y, 1],
    ];

    const b = [dst[0].x, dst[0].y, dst[1].x, dst[1].y, dst[2].x, dst[2].y];

    // Solve using simple matrix operations (for 3 points, we have exact solution)
    const result = solveLinearSystem(A, b);

    return [
        [result[0], result[1], result[2]],
        [result[3], result[4], result[5]],
    ];
}

/**
 * Simple linear system solver for 6x6 matrix
 */
function solveLinearSystem(A: number[][], b: number[]): number[] {
    const n = b.length;
    const augmented = A.map((row, i) => [...row, b[i]]);

    // Gaussian elimination with partial pivoting
    for (let col = 0; col < n; col++) {
        // Find pivot
        let maxRow = col;
        for (let row = col + 1; row < n; row++) {
            if (Math.abs(augmented[row][col]) > Math.abs(augmented[maxRow][col])) {
                maxRow = row;
            }
        }
        [augmented[col], augmented[maxRow]] = [augmented[maxRow], augmented[col]];

        // Eliminate
        for (let row = col + 1; row < n; row++) {
            const factor = augmented[row][col] / augmented[col][col];
            for (let j = col; j <= n; j++) {
                augmented[row][j] -= factor * augmented[col][j];
            }
        }
    }

    // Back substitution
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
        x[i] = augmented[i][n];
        for (let j = i + 1; j < n; j++) {
            x[i] -= augmented[i][j] * x[j];
        }
        x[i] /= augmented[i][i];
    }

    return x;
}

/**
 * Apply affine transformation to an image using canvas
 */
export function applyAffineTransform(
    sourceCanvas: HTMLCanvasElement,
    transform: number[][],
    outputSize: number = 112
): HTMLCanvasElement {
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = outputSize;
    outputCanvas.height = outputSize;
    const ctx = outputCanvas.getContext('2d')!;

    // Get source image data
    const srcCtx = sourceCanvas.getContext('2d')!;
    const srcData = srcCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
    const dstData = ctx.createImageData(outputSize, outputSize);

    // Inverse transform matrix for backward mapping
    const [a, b, c] = transform[0];
    const [d, e, f] = transform[1];
    const det = a * e - b * d;
    const invA = e / det;
    const invB = -b / det;
    const invC = (b * f - c * e) / det;
    const invD = -d / det;
    const invE = a / det;
    const invF = (c * d - a * f) / det;

    // Backward mapping with bilinear interpolation
    for (let y = 0; y < outputSize; y++) {
        for (let x = 0; x < outputSize; x++) {
            // Map destination pixel to source
            const srcX = invA * x + invB * y + invC;
            const srcY = invD * x + invE * y + invF;

            // Bilinear interpolation
            const x0 = Math.floor(srcX);
            const y0 = Math.floor(srcY);
            const x1 = x0 + 1;
            const y1 = y0 + 1;

            if (x0 >= 0 && x1 < sourceCanvas.width && y0 >= 0 && y1 < sourceCanvas.height) {
                const dx = srcX - x0;
                const dy = srcY - y0;

                for (let c = 0; c < 4; c++) {
                    const v00 = srcData.data[(y0 * sourceCanvas.width + x0) * 4 + c];
                    const v01 = srcData.data[(y0 * sourceCanvas.width + x1) * 4 + c];
                    const v10 = srcData.data[(y1 * sourceCanvas.width + x0) * 4 + c];
                    const v11 = srcData.data[(y1 * sourceCanvas.width + x1) * 4 + c];

                    const value =
                        v00 * (1 - dx) * (1 - dy) +
                        v01 * dx * (1 - dy) +
                        v10 * (1 - dx) * dy +
                        v11 * dx * dy;

                    dstData.data[(y * outputSize + x) * 4 + c] = Math.round(value);
                }
            }
        }
    }

    ctx.putImageData(dstData, 0, 0);
    return outputCanvas;
}

/**
 * Extract aligned face from video using FaceMesh landmarks
 * Returns a 112x112 canvas with the aligned face, or null if alignment fails
 */
export function alignFaceWithLandmarks(
    videoElement: HTMLVideoElement,
    landmarks: { x: number; y: number; z?: number }[],
    outputSize: number = 112
): HTMLCanvasElement | null {
    if (!landmarks || landmarks.length < 468) {
        console.warn('Not enough landmarks for alignment, need 468, got:', landmarks?.length);
        return null;
    }

    const videoWidth = videoElement.videoWidth;
    const videoHeight = videoElement.videoHeight;

    // Extract key points from landmarks (convert normalized to pixel coords)
    const leftEye = {
        x: landmarks[FACEMESH_LANDMARKS.leftEye].x * videoWidth,
        y: landmarks[FACEMESH_LANDMARKS.leftEye].y * videoHeight,
    };
    const rightEye = {
        x: landmarks[FACEMESH_LANDMARKS.rightEye].x * videoWidth,
        y: landmarks[FACEMESH_LANDMARKS.rightEye].y * videoHeight,
    };
    const nose = {
        x: landmarks[FACEMESH_LANDMARKS.nose].x * videoWidth,
        y: landmarks[FACEMESH_LANDMARKS.nose].y * videoHeight,
    };

    // Create source canvas from video
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = videoWidth;
    srcCanvas.height = videoHeight;
    const srcCtx = srcCanvas.getContext('2d')!;
    srcCtx.drawImage(videoElement, 0, 0);

    // Compute affine transform
    const srcPoints = [leftEye, rightEye, nose];
    const dstPoints = [
        ARCFACE_REFERENCE_POINTS.leftEye,
        ARCFACE_REFERENCE_POINTS.rightEye,
        ARCFACE_REFERENCE_POINTS.nose,
    ];

    try {
        const transform = computeAffineTransform(srcPoints, dstPoints);
        const alignedCanvas = applyAffineTransform(srcCanvas, transform, outputSize);
        return alignedCanvas;
    } catch (error) {
        console.error('Failed to compute affine transform:', error);
        return null;
    }
}

/**
 * Get face bounding box from FaceMesh landmarks
 */
export function getFaceBoundingBoxFromLandmarks(
    landmarks: { x: number; y: number }[],
    videoWidth: number,
    videoHeight: number,
    padding: number = 0.1
): { x: number; y: number; width: number; height: number } | null {
    if (!landmarks || landmarks.length === 0) return null;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    for (const lm of landmarks) {
        minX = Math.min(minX, lm.x);
        minY = Math.min(minY, lm.y);
        maxX = Math.max(maxX, lm.x);
        maxY = Math.max(maxY, lm.y);
    }

    const width = maxX - minX;
    const height = maxY - minY;

    // Add padding
    minX = Math.max(0, minX - width * padding);
    minY = Math.max(0, minY - height * padding);
    maxX = Math.min(1, maxX + width * padding);
    maxY = Math.min(1, maxY + height * padding);

    return {
        x: minX * videoWidth,
        y: minY * videoHeight,
        width: (maxX - minX) * videoWidth,
        height: (maxY - minY) * videoHeight,
    };
}

export { FACEMESH_LANDMARKS };
