import { useCallback, useRef } from "react";
import { Animated, Easing } from "react-native";

import { useMotion } from "./motion";
import { SHAKE_MS, SHAKE_STEPS } from "./shake";

/**
 * The shake a control answers with when it refuses: `shift` goes into its
 * translateX and `shake` runs it once.
 */
export function useShake(): { shift: Animated.Value; shake: () => void } {
  const { intensity } = useMotion();
  const shift = useRef(new Animated.Value(0)).current;
  const level = useRef(0);
  level.current = SHAKE_MS[intensity];
  const shake = useCallback(() => {
    const ms = level.current;
    if (!ms) return;
    shift.setValue(0);
    const leg = { duration: ms / SHAKE_STEPS.length, easing: Easing.bezier(0.42, 0, 0.58, 1), useNativeDriver: true };
    Animated.sequence(SHAKE_STEPS.map((toValue) => Animated.timing(shift, { ...leg, toValue }))).start();
  }, [shift]);
  return { shift, shake };
}
