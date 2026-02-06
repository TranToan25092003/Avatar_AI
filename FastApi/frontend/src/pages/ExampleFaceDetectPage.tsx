/**
 * Ví dụ sử dụng useFaceDetection hook
 * 
 * Copy code này vào bất kỳ page nào muốn detect mặt
 */

import { useEffect } from 'react';
import { useFaceDetection } from '../hooks/useFaceDetection';

const ExampleFaceDetectPage = () => {
    const {
        videoRef,
        canvasRef,
        state,
        startDetection,
        stopDetection,
        resetTracking,
    } = useFaceDetection({
        maxFaces: 1,
        videoWidth: 640,
        videoHeight: 480,
        drawLandmarks: true,
        drawBoundingBox: true,
        drawStabilityBar: true,
    });

    // Auto-start khi model loaded
    useEffect(() => {
        if (state.isModelLoaded && !state.isDetecting) {
            startDetection();
        }
    }, [state.isModelLoaded, state.isDetecting, startDetection]);

    return (
        <div style={{ position: 'relative', width: '640px', height: '480px' }}>
            <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ width: '100%', height: '100%', position: 'absolute' }}
            />
            <canvas
                ref={canvasRef}
                style={{ width: '100%', height: '100%', position: 'absolute' }}
            />

            {/* Loading indicator */}
            {!state.isModelLoaded && (
                <div style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    backgroundColor: 'rgba(0, 0, 0, 0.7)',
                    color: 'white',
                    padding: '20px',
                    borderRadius: '8px',
                    fontSize: '18px'
                }}>
                    Loading FaceMesh model...
                </div>
            )}

            {/* Notification */}
            {state.notification && (
                <div style={{
                    position: 'absolute',
                    top: '20px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    backgroundColor: '#ff6b6b',
                    color: 'white',
                    padding: '12px 24px',
                    borderRadius: '8px',
                    zIndex: 1000,
                    fontWeight: 'bold',
                    fontSize: '16px'
                }}>
                    {state.notification}
                </div>
            )}

            {/* Status bar */}
            <div style={{
                position: 'absolute',
                bottom: '10px',
                left: '10px',
                backgroundColor: 'rgba(0, 0, 0, 0.7)',
                color: 'white',
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '12px'
            }}>
                Mode: {state.trackingMode} | Stability: {Math.round(state.stabilityProgress)}%
            </div>

            {/* Control buttons */}
            <div style={{
                position: 'absolute',
                bottom: '10px',
                right: '10px',
                display: 'flex',
                gap: '8px'
            }}>
                <button onClick={state.isDetecting ? stopDetection : startDetection}>
                    {state.isDetecting ? 'Stop' : 'Start'}
                </button>
                <button onClick={resetTracking}>
                    Reset
                </button>
            </div>
        </div>
    );
};

export default ExampleFaceDetectPage;
