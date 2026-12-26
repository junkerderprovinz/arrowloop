import { memo, useCallback, useEffect, useRef, useState } from "react";
import { PixelRatio, ScrollView, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { componentText } from "@glimstone/core/componentTexts";
import { formatTime, segmentText, wheelValues } from "@glimstone/core/timePicker";

import { useT } from "./i18n";
import { useMotion } from "./motion";
import { softOn, space, text } from "./theme";
import { middleRow, MINUTE_STEP, rowAt, rowHeight, WHEEL_FADE, WHEEL_ROWS, WHEEL_WIDTH, wheelTurns } from "./timeWheel";
import { Button, Sheet, useTheme } from "./ui";

/** How long a wheel has to stand still before it counts as at rest, in ms. */
const REST_MS = 150;

/**
 * GlimStone's time sheet: a wheel for the hours and one for the minutes, with
 * the chosen time in the band across their middle. It starts at `time` each
 * time it is mounted.
 */
export function TimeSheet({
  title,
  time: [hour, minute],
  onApply,
  onClose,
}: {
  title: string;
  time: readonly [number, number];
  onApply: (time: string) => void;
  onClose: () => void;
}) {
  const { lang } = useT();
  const { p, corners, accent } = useTheme();
  const row = PixelRatio.roundToNearestPixel(rowHeight(useWindowDimensions().fontScale));
  const words = componentText(lang).timePicker;
  const picked = useRef({ hour, minute });
  const apply = () => {
    onClose();
    if (picked.current.hour !== hour || picked.current.minute !== minute) onApply(formatTime([picked.current.hour, picked.current.minute])!);
  };
  return (
    <Sheet
      open
      centred
      title={title}
      onClose={onClose}
      foot={
        <>
          <Button label={words.cancel} labelKey="confirm.cancel" onPress={onClose} />
          <Button label={words.apply} glyph="IconCheck" tone="accent" onPress={apply} />
        </>
      }
    >
      <View style={styles.wheels}>
        <View style={[styles.band, corners.control, { top: row * Math.floor(WHEEL_ROWS / 2), height: row, backgroundColor: softOn(accent) }]} />
        <Wheel label={words.hour} at={0} start={hour} row={row} onPick={(value) => (picked.current.hour = value)} />
        <Text style={[styles.colon, { color: p.textMuted }]} importantForAccessibility="no">
          :
        </Text>
        <Wheel label={words.minute} at={1} start={minute} row={row} onPick={(value) => (picked.current.minute = value)} />
      </View>
    </Sheet>
  );
}

/** The wheel for the hours (`at` 0) or the minutes (`at` 1), which comes round again at either end. */
function Wheel({ label, at, start, row: height, onPick }: { label: string; at: 0 | 1; start: number; row: number; onPick: (value: number) => void }) {
  const { p } = useTheme();
  const { intensity } = useMotion();
  const moves = intensity !== "off";
  const [values] = useState(() => wheelValues(at, start, MINUTE_STEP));
  const count = values.length;
  const [index, setIndex] = useState(() => values.indexOf(start));
  const [first] = useState(() => ({ x: 0, y: middleRow(index, count) * height }));
  const chosen = useRef(middleRow(index, count));
  // The row a turn is on its way to, which counts as chosen before it arrives.
  const aim = useRef<number | null>(null);
  const dragged = useRef(false);
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const scroller = useRef<ScrollView>(null);
  useEffect(() => () => clearTimeout(resting.current), []);

  const choose = (next: number) => {
    chosen.current = next;
    setIndex(next % count);
    onPick(values[next % count]!);
  };
  // Back in the middle turn it shows the same rows, with as far to fling
  // either way as before.
  const rest = () => {
    aim.current = null;
    const middle = middleRow(chosen.current, count);
    if (middle === chosen.current) return;
    chosen.current = middle;
    scroller.current?.scrollTo({ y: middle * height, animated: false });
  };
  const restSoon = () => {
    clearTimeout(resting.current);
    if (!dragged.current) resting.current = setTimeout(rest, REST_MS);
  };
  const turnTo = (next: number) => {
    aim.current = next;
    choose(next);
    scroller.current?.scrollTo({ y: next * height, animated: moves });
    restSoon();
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const under = rowAt(e.nativeEvent.contentOffset.y, height, count);
    if (aim.current === under) aim.current = null;
    if (aim.current === null) choose(under);
    restSoon();
  };

  // One function for every row, so that a turn draws only the rows it changes.
  const turn = useRef(turnTo);
  turn.current = turnTo;
  const onTap = useCallback((index: number) => turn.current(index), []);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: segmentText(values[index]!) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => turnTo(chosen.current + (e.nativeEvent.actionName === "increment" ? 1 : -1))}
      style={{ width: WHEEL_WIDTH, height: height * WHEEL_ROWS }}
    >
      <ScrollView
        ref={scroller}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        importantForAccessibility="no-hide-descendants"
        contentOffset={first}
        contentContainerStyle={{ paddingVertical: height * Math.floor(WHEEL_ROWS / 2) }}
        snapToInterval={height}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        scrollEventThrottle={16}
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          dragged.current = true;
          aim.current = null;
          clearTimeout(resting.current);
        }}
        onScrollEndDrag={() => {
          dragged.current = false;
          restSoon();
        }}
      >
        {Array.from({ length: wheelTurns(count) * count }, (_, i) => (
          <WheelRow key={i} index={i} value={values[i % count]!} chosen={i % count === index} ink={i % count === index ? p.text : p.textMuted} height={height} onTap={onTap} />
        ))}
      </ScrollView>
      <Fade ground={p.surface} />
    </View>
  );
}

const WheelRow = memo(function WheelRow({
  index,
  value,
  chosen,
  ink,
  height,
  onTap,
}: {
  index: number;
  value: number;
  chosen: boolean;
  ink: string;
  height: number;
  onTap: (index: number) => void;
}) {
  return (
    <View style={[styles.row, { height }]} onStartShouldSetResponder={() => true} onResponderRelease={() => onTap(index)}>
      <Text style={[styles.value, chosen ? styles.chosen : null, { color: ink }]}>{segmentText(value)}</Text>
    </View>
  );
});

/** Lets a wheel's rows run out toward its ends. React Native has no mask, so the sheet's own colour lies over them. */
function Fade({ ground }: { ground: string }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor={ground} stopOpacity={1} />
            <Stop offset={WHEEL_FADE} stopColor={ground} stopOpacity={0} />
            <Stop offset={1 - WHEEL_FADE} stopColor={ground} stopOpacity={0} />
            <Stop offset={1} stopColor={ground} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fade)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  // A time reads left to right in every language.
  wheels: { direction: "ltr", flexDirection: "row", alignItems: "center", justifyContent: "center" },
  band: { position: "absolute", left: 0, right: 0 },
  colon: { paddingHorizontal: space.xs, fontSize: text.status },
  row: { alignItems: "center", justifyContent: "center" },
  value: { fontSize: text.status, fontVariant: ["tabular-nums"] },
  chosen: { fontWeight: "600" },
});
