import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform } from "react-native";
import type { ViewProps } from "react-native";
import { InView } from "react-native-intersection-observer";

import { useReducedMotion } from "@/hooks/use-reduced-motion";

export type RevealProps = ViewProps & {
  readonly delay?: number;
  readonly direction?: "down" | "left" | "right" | "up";
  readonly distance?: number;
  readonly once?: boolean;
};

export const Reveal = ({
  delay = 0,
  direction = "up",
  distance = 16,
  once = true,
  style,
  children,
  ...props
}: RevealProps) => {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  const revealed = useRef(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (reduced === undefined) return;
    if (reduced) {
      progress.setValue(1);
      return;
    }
    if (!visible && once && revealed.current) return;
    if (visible) revealed.current = true;
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      delay: visible ? delay * 1000 : 0,
      duration: visible ? 350 : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [delay, once, progress, reduced, visible]);
  const offset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [(direction === "down" || direction === "right" ? -1 : 1) * distance, 0],
  });
  return (
    <InView onChange={setVisible}>
      <Animated.View
        {...props}
        style={[
          style,
          {
            opacity: reduced !== false ? 1 : progress,
            transform: [
              {
                translateX:
                  reduced === false && (direction === "left" || direction === "right") ? offset : 0,
              },
              {
                translateY:
                  reduced === false && (direction === "up" || direction === "down") ? offset : 0,
              },
            ],
          },
        ]}
      >
        {children}
      </Animated.View>
    </InView>
  );
};
