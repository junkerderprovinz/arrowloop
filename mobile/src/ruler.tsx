import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

/** A view's width in whole points, known before the first paint. */
export function widthOf(view: View | null): number {
  return (view as unknown as { offsetWidth: number } | null)?.offsetWidth ?? 0;
}

/** The width that holds what a view measures, whose own may have been rounded down. */
export function needOf(view: View | null): number {
  return widthOf(view) + 1;
}

/** Lays its content out unseen on far more room than a screen has, so nothing wraps before it is measured. */
export function Ruler({ children }: { children: ReactNode }) {
  return (
    <View style={styles.ruler} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  ruler: { position: "absolute", left: 0, top: 0, width: 4000, opacity: 0, alignItems: "flex-start" },
});
