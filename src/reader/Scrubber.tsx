import React, { useRef, useState } from "react";
import { StyleSheet, View, type GestureResponderEvent } from "react-native";

/** Position slider. Moves freely under the finger and jumps once, on release. */
export function Scrubber({ value, max, color, track, rtl, label, onPreview, onCommit }: { value: number; max: number; color: string; track: string; rtl: boolean; label: string; onPreview: (v: number | null) => void; onCommit: (v: number) => void }) {
  const [width, setWidth] = useState(1);
  const [drag, setDrag] = useState<number | null>(null);
  const latest = useRef(value);
  const shown = drag ?? value;
  const ratio = max > 0 ? Math.max(0, Math.min(1, shown / max)) : 0;
  const move = (e: GestureResponderEvent) => {
    const r = Math.max(0, Math.min(1, e.nativeEvent.locationX / width));
    const v = Math.round((rtl ? 1 - r : r) * max);
    latest.current = v;
    setDrag(v);
    onPreview(v);
  };
  const finish = (commit: boolean) => {
    setDrag(null);
    onPreview(null);
    if (commit) onCommit(latest.current);
  };
  const step = Math.max(1, Math.round(max / 20));
  return (
    <View
      style={styles.slider}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={move}
      onResponderMove={move}
      onResponderRelease={() => finish(true)}
      onResponderTerminate={() => finish(false)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => onCommit(Math.max(0, Math.min(max, value + (e.nativeEvent.actionName === "increment" ? step : -step))))}
    >
      {/* Touches must land on the slider itself: locationX is relative to the view that was hit. */}
      <View pointerEvents="none" style={[styles.track, { backgroundColor: track, flexDirection: rtl ? "row-reverse" : "row" }]}>
        <View style={{ width: `${ratio * 100}%`, backgroundColor: color, borderRadius: 2 }} />
      </View>
      <View pointerEvents="none" style={[styles.thumb, { backgroundColor: color, left: (rtl ? 1 - ratio : ratio) * (width - 20) }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  slider: { height: 48, justifyContent: "center" },
  track: { height: 4, borderRadius: 2 },
  thumb: { position: "absolute", width: 20, height: 20, borderRadius: 10 },
});
