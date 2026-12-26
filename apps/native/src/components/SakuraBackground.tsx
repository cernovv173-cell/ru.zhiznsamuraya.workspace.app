import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useState } from "react";
import { AppState, Image, Platform, StyleSheet, View } from "react-native";

import { useReducedMotion } from "@/hooks/use-reduced-motion";

import sakuraEveningPoster from "../../assets/sakura-evening-poster.jpg";
import sakuraEveningVideo from "../../assets/sakura-evening.mp4";

type SakuraBackgroundProps = {
  tone?: "paper" | "ink";
  active?: boolean;
};

const overlays = {
  paper: "rgba(251, 243, 250, 0.3)",
  ink: "rgba(30, 27, 49, 0.55)",
} as const;

export const SakuraBackground = ({ tone = "paper", active = true }: SakuraBackgroundProps) => {
  const nativeReduceMotion = useReducedMotion();
  const [webReduceMotion, setWebReduceMotion] = useState(
    () =>
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
  );
  const [appState, setAppState] = useState(AppState.currentState);
  const reduceMotion = Platform.OS === "web" ? webReduceMotion : nativeReduceMotion;
  const player = useVideoPlayer(sakuraEveningVideo, (videoPlayer) => {
    videoPlayer.loop = true;
    videoPlayer.muted = true;
  });

  useEffect(() => {
    const subscription = AppState.addEventListener("change", setAppState);
    if (Platform.OS !== "web" || typeof window === "undefined" || !window.matchMedia) {
      return () => subscription.remove();
    }

    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setWebReduceMotion(query.matches);
    query.addEventListener("change", updateMotionPreference);
    return () => {
      subscription.remove();
      query.removeEventListener("change", updateMotionPreference);
    };
  }, []);

  useEffect(() => {
    if (!active || appState !== "active" || reduceMotion !== false) {
      player.pause();
      return;
    }

    player.play();
    return () => player.pause();
  }, [active, appState, player, reduceMotion]);

  return (
    <View
      pointerEvents="none"
      style={styles.backdrop}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image source={sakuraEveningPoster} resizeMode="cover" style={StyleSheet.absoluteFill} />
      {!reduceMotion ? (
        <VideoView
          player={player}
          contentFit="cover"
          nativeControls={false}
          allowsPictureInPicture={false}
          surfaceType="textureView"
          useExoShutter={false}
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.video]}
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: overlays[tone] }]} />
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
    zIndex: 0,
  },
  video: {
    backgroundColor: "transparent",
  },
});
