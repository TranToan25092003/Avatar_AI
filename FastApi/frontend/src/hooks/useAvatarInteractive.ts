import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mergeAvatarConfig } from "../config/avatarconfig";
import {
  AvatarState,
  type AvatarConfig,
  type AvatarInteractiveState,
  type AvatarStateType,
} from "../types/AvatarTypes";
import { useFaceDetection } from "./useFaceDetection";
import {
  generateFaceId,
  isInCooldownPeriod,
  recordGreeting,
  recordUserSession,
} from "../helper/sessionTracking";

/**
 *
 * @param customConfig
 * @param onFaceLostReset - Callback when face is lost for 8s and state resets to IDLE
 * @returns
 */
export const useAvatarInteractive = (
  customConfig?: Partial<AvatarConfig>,
  onFaceLostReset?: () => void
) => {
  // Merge custom config with default config
  const config = mergeAvatarConfig(customConfig);

  //   State
  const [state, setState] = useState<AvatarInteractiveState>({
    currentState: AvatarState.IDLE,
    hasFace: false,
    isInCooldown: false,
    currentTranscript: "",
    currentResponse: "",
    currentSession: null,
    isLoadingResponse: false,
    error: null,
    isContinuousListening: false,
  });

  //   Ref for timeout and face id
  const listeningTimeoutRef = useRef<number | null>(null);
  const currentFaceIdRef = useRef<string | null>(null);
  const cooldownIntervalRef = useRef<number | null>(null); // Track cooldown interval
  const faceLostTimeoutRef = useRef<number | null>(null);

  //   Face detection options
  const faceDetectionOptions = useMemo(
    () => ({
      maxFaces: config.faceDetection.maxFaces,
      minDetectionConfidence: config.faceDetection.minConfidence,
      minTrackingConfidence: config.faceDetection.minConfidence,
    }),
    [config.faceDetection.maxFaces, config.faceDetection.minConfidence]
  );

  //   Face detection
  const faceDetection = useFaceDetection(faceDetectionOptions);

  //   Transition to state
  const transitionToState = useCallback((newState: AvatarStateType) => {
    setState((prev) => ({
      ...prev,
      currentState: newState,
    }));

    if (listeningTimeoutRef.current) {
      clearTimeout(listeningTimeoutRef.current);
      listeningTimeoutRef.current = null;
    }
  }, []);

  //   Handle face detected
  const handleFaceDetected = useCallback(
    (landmarks: any) => {
      console.log("Face detected (❁´◡`❁)");
      const faceId = generateFaceId(landmarks);

      if (faceLostTimeoutRef.current) {
        clearTimeout(faceLostTimeoutRef.current);
        faceLostTimeoutRef.current = null;
        console.log("✅ Face returned, cancelled reset timeout");
      }
      currentFaceIdRef.current = faceId;

      setState((prev) => ({
        ...prev,
        hasFace: true,
      }));

      //   Skip if not in idle state
      if (state.currentState !== AvatarState.IDLE) {
        return;
      }

      //   Skip greeting if session tracking is enabled and user has been greeted recently
      if (isInCooldownPeriod(config.greetingCoolDowns)) {
        console.log("skip greeting");
        recordGreeting();
        setState((prev) => ({
          ...prev,
          isInCooldown: true,
        }));
        return;
      }

      const session = recordUserSession(faceId);
      setState((prev) => ({
        ...prev,
        currentSession: session,
        isInCooldown: false,
      }));
      recordGreeting();
      transitionToState(AvatarState.GREETING);
    },
    [state.currentState, config, transitionToState]
  );

  //   Handle face lost
  const handleFaceLost = useCallback(() => {
    console.log("Face lost (*/ω＼*)");
    setState((prev) => ({
      ...prev,
      hasFace: false,
    }));

    if (faceLostTimeoutRef.current) {
      clearTimeout(faceLostTimeoutRef.current);
    }

    faceLostTimeoutRef.current = setTimeout(() => {
      console.log("⏰ Face lost 8s → Reset to IDLE");
      transitionToState(AvatarState.IDLE);

      setState((prev) => ({
        ...prev,
        currentTranscript: "",
        currentResponse: "",
        isLoadingResponse: false,
        error: null,
        isContinuousListening: false,
      }));

      // Call reset callback if provided (after 8s face lost)
      if (onFaceLostReset) {
        onFaceLostReset();
      }
    }, 8000) as any;
  }, [state.currentState, transitionToState]);

  //   Handle greeting complete
  const handleGreetingComplete = useCallback(() => {
    transitionToState(AvatarState.LISTENING);

    listeningTimeoutRef.current = setTimeout(() => {
      console.log("listening timeout");
      transitionToState(AvatarState.IDLE);
    }, config.listeningTimeOutMs) as any;
  }, [config.listeningTimeOutMs, transitionToState]);

  //   Handle speech detected
  const handleSpeechDetected = useCallback((transcript: string) => {
    console.log("📝 handleSpeechDetected:", transcript);
    if (listeningTimeoutRef.current) {
      clearTimeout(listeningTimeoutRef.current);
      listeningTimeoutRef.current = null;
    }

    setState((prev) => ({
      ...prev,
      currentTranscript: transcript,
    }));
  }, []);

  //   Handle speech final
  const handleSpeechFinal = useCallback(
    (transcript: string) => {
      console.log("📝 Final transcript:", transcript);
      if (listeningTimeoutRef.current) {
        clearTimeout(listeningTimeoutRef.current);
        listeningTimeoutRef.current = null;
      }

      transitionToState(AvatarState.THINKING);

      setState((prev) => ({
        ...prev,
        currentTranscript: transcript,
        isLoadingResponse: true,
      }));
    },
    [transitionToState]
  );

  //   Handle AI response
  const handleAiResponse = useCallback(
    (response: string) => {
      console.log("AI response");
      setState((prev) => ({
        ...prev,
        currentResponse: response,
        isLoadingResponse: false,
      }));

      transitionToState(AvatarState.SPEAKING);
    },
    [transitionToState]
  );

  //   Handle TTS complete
  const handleTtsComplete = useCallback(() => {
    console.log("TTS complete");
    setState((prev) => ({
      ...prev,
      currentResponse: "",
      currentTranscript: "",
    }));

    console.log(
      `------------------------- ${state.hasFace}---------------------------`
    );
    if (state.hasFace) {
      console.log("Face still present -> continue listening");
      transitionToState(AvatarState.LISTENING);

      listeningTimeoutRef.current = setTimeout(() => {
        console.log("listening timeout");
        transitionToState(AvatarState.IDLE);
      }, config.listeningTimeOutMs) as any;
      return;
    }

    transitionToState(AvatarState.IDLE);
  }, [transitionToState, state.hasFace, config.listeningTimeOutMs]);

  // Handle interrupt
  const handleInterrupt = useCallback(() => {
    console.log("🛑 User interrupt detected");

    if (listeningTimeoutRef.current) {
      clearTimeout(listeningTimeoutRef.current);
      listeningTimeoutRef.current = null;
    }

    transitionToState(AvatarState.THINKING);

    setState((prev) => ({
      ...prev,
      isLoadingResponse: true,
    }));
  }, [transitionToState]);

  // set continuos listening state
  const setContinuousListening = useCallback((isListening: boolean) => {
    setState((prev) => ({
      ...prev,
      isContinuousListening: isListening,
    }));
  }, []);

  //   Face detection
  useEffect(() => {
    const { state: faceState } = faceDetection;

    if (!faceState.isModelLoaded || !faceState.isDetecting) return;

    if (
      (faceState.trackingMode === "single" ||
        faceState.trackingMode === "multi") &&
      faceState.stabilityProgress >= 95
    ) {
      if (
        !state.hasFace &&
        faceState.currentLandmarks?.multiFaceLandmarks?.[0]
      ) {
        const landmarks = faceState.currentLandmarks.multiFaceLandmarks[0];
        handleFaceDetected(landmarks);
      } else if (state.hasFace && !cooldownIntervalRef.current) {
        // Face VẪN ở trong cam → start interval reset cooldown mỗi 5s
        cooldownIntervalRef.current = setInterval(() => {
          console.log("🔄 Resetting cooldown...");
          recordGreeting();
        }, 5000) as any;
      }
    } else if (faceState.trackingMode === "none" && state.hasFace) {
      //
      if (cooldownIntervalRef.current) {
        clearInterval(cooldownIntervalRef.current);
        cooldownIntervalRef.current = null;
      }
      handleFaceLost();
    }
  }, [
    faceDetection.state.isModelLoaded,
    faceDetection.state.isDetecting,
    faceDetection.state.trackingMode,
    faceDetection.state.currentLandmarks,
    state.hasFace,
    handleFaceDetected,
    handleFaceLost,
  ]);

  return {
    state,
    faceDetection,
    transitionToState,
    handleFaceDetected,
    handleFaceLost,
    handleGreetingComplete,
    handleSpeechDetected,
    handleSpeechFinal,
    handleAiResponse,
    handleTtsComplete,
    handleInterrupt,
    setContinuousListening,
  };
};
