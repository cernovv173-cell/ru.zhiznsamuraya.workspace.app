import { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";

import { Text } from "@/components/ui/text";
import { formatCount, formatMoney } from "@/lib/format";

type AnimatedNumberProps = {
  value: number;
  suffix?: string;
  prefix?: string;
  duration?: number;
  className?: string;
  money?: boolean;
};

export const AnimatedNumber = ({
  value,
  suffix = "",
  prefix = "",
  duration = 900,
  className,
  money = false,
}: AnimatedNumberProps) => {
  const [animation] = useState(() => new Animated.Value(0));
  const [visibleValue, setVisibleValue] = useState(0);
  const target = Number.isFinite(value) ? value : 0;

  useEffect(() => {
    animation.stopAnimation();
    animation.setValue(0);
    const listener = animation.addListener(({ value: nextValue }) => setVisibleValue(nextValue));
    const motion = Animated.timing(animation, {
      toValue: target,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    motion.start();
    return () => {
      motion.stop();
      animation.removeListener(listener);
    };
  }, [animation, duration, target]);

  const text = money ? formatMoney(Math.round(visibleValue) * 100) : formatCount(visibleValue);
  return <Text className={className}>{`${prefix}${text}${suffix}`}</Text>;
};

export const AnimatedMoney = ({
  kopecks,
  className,
}: {
  kopecks: string | number | bigint;
  className?: string;
}) => {
  const value = Number(kopecks) / 100;
  return <AnimatedNumber value={Number.isFinite(value) ? value : 0} className={className} money />;
};
