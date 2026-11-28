import { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Glyph } from "./glyphs";
import { useT } from "./i18n";
import { menuRoom } from "./layout";
import { endEdge, space, text, TOUCH } from "./theme";
import { Button, Press, useTheme } from "./ui";

/**
 * One row of the menu. There is no danger style and no line before a delete:
 * every delete asks first, and the question is the warning (GlimStone rule 54).
 */
export interface CardAction {
  label: string;
  glyph: string;
  onPress: () => void;
}

/**
 * The More button on a card's top right, for the card's rarer actions: a
 * square button with the More glyph, as tall as the buttons beside it, whose
 * name a screen reader says. The menu
 * opens next to it, since it belongs to one card; it is a Modal because React
 * Native has no other way to float above the list.
 */
export function CardMenu({
  items,
  glyphOnly,
  snug,
}: {
  items: CardAction[];
  /** The single action, which stands as a button of its own, shows its glyph alone. */
  glyphOnly?: boolean;
  /** Half the side padding, for a row that shares a narrow screen between its buttons. */
  snug?: boolean;
}) {
  const { t } = useT();
  const { p, corners } = useTheme();
  const screen = useWindowDimensions();
  const button = useRef<View>(null);
  const [at, setAt] = useState<{ top: number; edge: { left?: number; right?: number }; room: number } | null>(null);

  // A single action stands as a plain button, since a menu would only hide it.
  const only = items.length === 1 ? items[0] : undefined;

  // The menu opens only once the button is measured, so it never paints at
  // the top left for a frame.
  const open = () => {
    button.current?.measureInWindow((x, y, w, h) => {
      const height = items.length * TOUCH + space.sm * 2;
      const edge = endEdge(x, w, screen.width);
      setAt({
        // Above the button when there is no room below it.
        top: y + h + space.xs + height > screen.height ? Math.max(space.sm, y - height) : y + h + space.xs,
        edge,
        room: menuRoom(screen.width, edge.left ?? edge.right ?? 0, space.lg),
      });
    });
  };

  if (only) {
    return <Button label={only.label} glyph={only.glyph} glyphOnly={glyphOnly} snug={snug} wide={false} onPress={only.onPress} />;
  }

  return (
    <>
      {/* Measured through this view, since the button does not hand out its own. */}
      <View ref={button} collapsable={false}>
        <Button label={t("more.title")} glyph="IconMore" glyphOnly snug={snug} wide={false} onPress={open} />
      </View>
      <Modal
        visible={at !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAt(null)}
      >
        <Pressable style={[styles.ground, { backgroundColor: p.scrim }]} onPress={() => setAt(null)}>
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: p.surface, ...corners.card, top: at?.top, ...at?.edge, maxWidth: at?.room },
            ]}
            onPress={() => {}}
          >
            {items.map((item) => (
              <Press
                key={item.label}
                android_ripple={{ color: p.hover }}
                onPress={() => {
                  // Closed first, so a delete's confirmation does not open
                  // behind the sheet.
                  setAt(null);
                  item.onPress();
                }}
                style={[styles.row, corners.control]}
              >
                <Glyph name={item.glyph} color={p.textSub} size={18} />
                <Text style={[styles.rowText, { color: p.text }]} numberOfLines={2}>
                  {item.label}
                </Text>
              </Press>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  // Fills the screen so a tap anywhere closes the menu.
  ground: { flex: 1 },
  sheet: {
    position: "absolute",
    minWidth: 200,
    padding: space.sm,
    elevation: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: TOUCH,
    paddingHorizontal: space.md,
  },
  // Measured at its own width rather than flex: 1, whose zero basis lets the
  // sheet shrink to its minimum and cut the label.
  rowText: { flexGrow: 1, flexShrink: 1, fontSize: text.body },
});
