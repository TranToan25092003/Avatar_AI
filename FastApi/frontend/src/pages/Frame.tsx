import MuxPlayer from "@mux/mux-player-react";
import { memo, useEffect, useRef, useState } from "react";
import MuxPlayerElement from "@mux/mux-player";
import { useMediaSync } from "../hooks/test/useMediaSync";
import idleVideo from "../assets/video/idle.mp4";

const idleVideoUrl = new URL(idleVideo, import.meta.url).href;

type FrameProps = {
  masterAudioRef: React.RefObject<HTMLAudioElement | null>;
  playlist: string[];
  isIdle: boolean;
  onPlaylistExhausted?: () => void;
  loopVideo?: boolean;
};

const Frame = ({
  masterAudioRef,
  playlist,
  isIdle,
  onPlaylistExhausted,
  loopVideo = false,
}: FrameProps) => {
  const primaryRef = useRef<MuxPlayerElement>(null);
  const secondaryRef = useRef<MuxPlayerElement>(null);
  const [usePrimary, setUsePrimary] = useState(true);
  const [videoIndex, setVideoIndex] = useState(0);
  const [isVideoReady, setIsVideoReady] = useState(false);

  // [NEW] Local state to control playlist update timing for fade-out effect
  const [activePlaylist, setActivePlaylist] = useState(playlist);
  const [isTransitioning, setIsTransitioning] = useState(false);

  useMediaSync({
    masterRef: masterAudioRef,
    slaveRef: primaryRef,
    syncCurrentTime: false,
  });

  useMediaSync({
    masterRef: masterAudioRef,
    slaveRef: secondaryRef,
    syncCurrentTime: false,
  });

  // [NEW] Handle playlist changes with fade-out
  useEffect(() => {
    // If receiving new playlist
    if (playlist !== activePlaylist) {
      // If we have a current video playing/ended, fade it out first
      if (activePlaylist.length > 0) {
        setIsTransitioning(true);

        // Wait for fade out animation (1000ms matches CSS transition)
        const timer = setTimeout(() => {
          setActivePlaylist(playlist);
          if (videoIndex >= playlist.length) setVideoIndex(0);
          setIsVideoReady(false);
          setIsTransitioning(false);
        }, 1000);

        return () => clearTimeout(timer);
      } else {
        // If coming from empty/idle, update immediately
        setActivePlaylist(playlist);
        if (videoIndex >= playlist.length) setVideoIndex(0);
        setIsVideoReady(false);
      }
    }
  }, [playlist, activePlaylist, videoIndex]);

  // reset index check (kept for safety, though handled in effect above)
  useEffect(() => {
    if (videoIndex >= activePlaylist.length) {
      setVideoIndex(0);
    }
  }, [activePlaylist.length, videoIndex]);

  const playActive = () => {
    const active = usePrimary ? primaryRef.current : secondaryRef.current;
    active?.play().catch(console.error);
  };

  useEffect(() => {
    if (isIdle || activePlaylist.length === 0) {
      primaryRef.current?.pause();
      secondaryRef.current?.pause();
      return;
    }
    playActive();
  }, [isIdle, usePrimary, activePlaylist.length]);

  const preloadNext = (el: MuxPlayerElement | null, nextSrc?: string) => {
    if (!el || !nextSrc) return;
    el.currentTime = 0;
    el.src = nextSrc;
    el.load();
  };

  const handleTimeUpdate = () => {
    if (isIdle || activePlaylist.length === 0) return;
    const activeEl = usePrimary ? primaryRef.current : secondaryRef.current;
    if (!activeEl || !activeEl.duration) return;

    if (activeEl.duration && activeEl.currentTime < 0.5) {
      const nextIdx = (videoIndex + 1) % activePlaylist.length;
      const bufferEl = usePrimary ? secondaryRef.current : primaryRef.current;
      preloadNext(bufferEl, activePlaylist[nextIdx]);
    }
  };

  // handle ended video
  const handleEnded = () => {
    if (isIdle || activePlaylist.length === 0) return;

    // if playlist only have 1 video
    if (activePlaylist.length === 1) {
      if (loopVideo) {
        const activeEl = usePrimary ? primaryRef.current : secondaryRef.current;
        if (activeEl) {
          activeEl.currentTime = 0;
          activeEl.play().catch((err) => {
            if (!(err instanceof DOMException && err.name === "AbortError")) {
              console.log(err);
            }
          });
        }
        return;
      }

      onPlaylistExhausted?.();
      return;
    }

    // Multiple videos in playlist
    const isLastVideo = videoIndex === activePlaylist.length - 1;

    if (isLastVideo && !loopVideo) {
      // Reached end of playlist and not looping -> call exhausted callback
      onPlaylistExhausted?.();
      return;
    }

    // Continue to next video (loop if needed)
    const nextIdx = (videoIndex + 1) % activePlaylist.length;
    setVideoIndex(nextIdx);
    setUsePrimary((prev) => !prev);
    const newActive = !usePrimary ? primaryRef.current : secondaryRef.current;
    if (newActive) {
      newActive.currentTime = 0;
    }
    newActive?.play().catch(console.error);
  };

  const activeSrc = activePlaylist[videoIndex] ?? "";
  const nextSrc =
    activePlaylist.length > 1
      ? activePlaylist[(videoIndex + 1) % activePlaylist.length]
      : activeSrc;

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Idle Video - always rendered with smooth transitions */}
      <MuxPlayer
        src={idleVideoUrl}
        autoPlay
        loop
        muted
        streamType="on-demand"
        nohotkeys
        className="absolute inset-0 w-full h-full object-cover pointer-events-none [&::part(control-bar)]:hidden [&::part(center-play-button)]:hidden [&::part(loading-indicator)]:hidden [&::part(gesture-layer)]:hidden [&::part(top-bar)]:hidden [&::part(poster)]:hidden"
        style={{
          opacity:
            isIdle ||
            activePlaylist.length === 0 ||
            !isVideoReady ||
            isTransitioning
              ? 1
              : 0,
          transform:
            isIdle ||
            activePlaylist.length === 0 ||
            !isVideoReady ||
            isTransitioning
              ? "scale(1)"
              : "scale(1.08)",
          filter:
            isIdle ||
            activePlaylist.length === 0 ||
            !isVideoReady ||
            isTransitioning
              ? "brightness(1)"
              : "brightness(1.3)",
          transition:
            "opacity 1000ms ease-in-out, transform 1000ms ease-in-out, filter 1000ms ease-in-out",
          zIndex:
            isIdle ||
            activePlaylist.length === 0 ||
            !isVideoReady ||
            isTransitioning
              ? 10
              : 5,
        }}
      />

      {/* Primary Video */}
      <MuxPlayer
        ref={primaryRef}
        src={activeSrc}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onCanPlay={() => usePrimary && setIsVideoReady(true)}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none [&::part(control-bar)]:hidden [&::part(center-play-button)]:hidden [&::part(loading-indicator)]:hidden [&::part(gesture-layer)]:hidden [&::part(top-bar)]:hidden [&::part(poster)]:hidden"
        style={{
          opacity:
            !isIdle &&
            activePlaylist.length > 0 &&
            usePrimary &&
            isVideoReady &&
            !isTransitioning
              ? 1
              : 0,
          transform:
            !isIdle &&
            activePlaylist.length > 0 &&
            usePrimary &&
            isVideoReady &&
            !isTransitioning
              ? "scale(1)"
              : "scale(0.95)",
          filter:
            !isIdle &&
            activePlaylist.length > 0 &&
            usePrimary &&
            isVideoReady &&
            !isTransitioning
              ? "brightness(1)"
              : "brightness(0.8)",
          transition:
            "opacity 1000ms ease-in-out, transform 1000ms ease-in-out, filter 1000ms ease-in-out",
          zIndex:
            usePrimary &&
            !isIdle &&
            activePlaylist.length > 0 &&
            isVideoReady &&
            !isTransitioning
              ? 10
              : 5,
        }}
        muted
        autoPlay
        preload="true"
        nohotkeys
        streamType="on-demand"
      />

      {/* Secondary Video (buffer) */}
      <MuxPlayer
        ref={secondaryRef}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none [&::part(control-bar)]:hidden [&::part(center-play-button)]:hidden [&::part(loading-indicator)]:hidden [&::part(gesture-layer)]:hidden [&::part(top-bar)]:hidden [&::part(poster)]:hidden"
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onCanPlay={() => !usePrimary && setIsVideoReady(true)}
        autoPlay
        preload="true"
        nohotkeys
        style={{
          opacity:
            !isIdle &&
            activePlaylist.length > 0 &&
            !usePrimary &&
            isVideoReady &&
            !isTransitioning
              ? 1
              : 0,
          transform:
            !isIdle &&
            activePlaylist.length > 0 &&
            !usePrimary &&
            isVideoReady &&
            !isTransitioning
              ? "scale(1)"
              : "scale(0.95)",
          filter:
            !isIdle &&
            activePlaylist.length > 0 &&
            !usePrimary &&
            isVideoReady &&
            !isTransitioning
              ? "brightness(1)"
              : "brightness(0.8)",
          transition:
            "opacity 1000ms ease-in-out, transform 1000ms ease-in-out, filter 1000ms ease-in-out",
          zIndex:
            !usePrimary &&
            !isIdle &&
            activePlaylist.length > 0 &&
            isVideoReady &&
            !isTransitioning
              ? 10
              : 5,
        }}
        muted
        src={nextSrc}
        streamType="on-demand"
      />
    </div>
  );
};

export default memo(Frame, (prev, next) => {
  const sameIdle = prev.isIdle === next.isIdle;
  const samePlaylist =
    prev.playlist.length === next.playlist.length &&
    prev.playlist.every((v, i) => {
      return v === next.playlist[i];
    });
  const sameLoopVideo = prev.loopVideo === next.loopVideo;
  const sameCallback = prev.onPlaylistExhausted === next.onPlaylistExhausted;

  return sameIdle && samePlaylist && sameLoopVideo && sameCallback;
});
