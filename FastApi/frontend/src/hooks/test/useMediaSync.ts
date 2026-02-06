import MuxPlayerElement from "@mux/mux-player";
import { type RefObject, useEffect } from "react";

type MediaElement = HTMLMediaElement | MuxPlayerElement;

interface UseMediaSyncProps {
  masterRef: RefObject<HTMLMediaElement | null>;
  slaveRef: RefObject<MediaElement | null>;
  syncThreshold?: number;
  syncCurrentTime?: boolean;
}

export const useMediaSync = ({
  masterRef,
  slaveRef,
  syncThreshold = 0.1,
  syncCurrentTime = true,
}: UseMediaSyncProps) => {
  useEffect(() => {
    const master = masterRef.current;

    const slave = slaveRef.current;

    if (!master || !slave) return;

    const handlePlay = () => {
      slave.play().catch(console.error);
    };

    const handlePause = () => {
      slave.pause();
    };

    const handleSeeking = () => {
      if (!syncCurrentTime) return;
      slave.currentTime = master.currentTime;
    };

    const handleUpdateTime = () => {
      if (!syncCurrentTime) return;
      const masterTime = master.currentTime as number;
      if (Math.abs(slave.currentTime - masterTime) > syncThreshold) {
        slave.currentTime = masterTime;
      }
    };

    const handleSlaveLoaded = () => {
      if (syncCurrentTime) {
        slave.currentTime = master.currentTime;
      } else {
        slave.currentTime = 0;
      }

      if (!master.paused) {
        slave.play().catch(console.error);
      }
    };

    master.addEventListener("play", handlePlay);
    master.addEventListener("pause", handlePause);
    master.addEventListener("seeking", handleSeeking);
    master.addEventListener("timeupdate", handleUpdateTime);
    slave.addEventListener("loadedmetadata", handleSlaveLoaded);

    return () => {
      master.removeEventListener("play", handlePlay);
      master.removeEventListener("pause", handlePause);
      master.removeEventListener("seeking", handleSeeking);
      master.removeEventListener("timeupdate", handleUpdateTime);
      slave.removeEventListener("loadedmetadata", handleSlaveLoaded);
    };
  }, [masterRef, slaveRef, syncThreshold, syncCurrentTime]);
};
