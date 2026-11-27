import { NavigationContext, NavigationRouteContext } from "@react-navigation/native";
import { useContext } from "react";
import { I18nManager, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFrame } from "./frame";
import { Glyph } from "./glyphs";
import { useT } from "./i18n";
import { pageTop, WIDE_ROOM } from "./layout";
import type { SettingsGroup, SettingsTile, TileId } from "./settingsTiles";
import { NAV_COLUMN, NAV_GAP } from "./settingsTiles";
import { space, text, TOUCH } from "./theme";
import { Press, useTheme } from "./ui";

// GlimStone's settings navigation in its two phone forms: the root of the
// settings, its groups as cards of rows that each lead on, and beside the side
// bar a light list in a column of its own, the chosen page tinted as the
// rail's is. A page opened from the root starts with a back link to it.

/** A chevron or a back arrow, pointing the way the reading goes. */
function Pointing({ forward, color, size }: { forward: boolean; color: string; size: number }) {
  // IconBack points left; it turns for forward, and again in a right-to-left
  // language, where the glyph is not mirrored by itself.
  const turned = forward !== I18nManager.isRTL;
  return (
    <View style={turned ? styles.turned : null}>
      <Glyph name="IconBack" color={color} size={size} />
    </View>
  );
}

/** The root of the settings on a phone: each group a card under its small title, each page a row with a chevron. */
export function SettingsRoot({ groups, onOpen }: { groups: SettingsGroup[]; onOpen: (tile: SettingsTile) => void }) {
  const { t } = useT();
  const { p, corners, edge } = useTheme();
  return (
    <View style={styles.root} accessibilityLabel={t("nav.settings")}>
      {groups.map((group) => (
        <View key={group.title} style={[styles.group, { backgroundColor: p.surface, ...corners.card }, edge]} accessibilityRole="list">
          <Text style={[styles.groupTitle, styles.rootTitle, { color: p.textMuted }]}>{t(group.title)}</Text>
          {group.tiles.map((tile) => (
            <Press
              key={tile.id}
              accessibilityRole="button"
              onPress={() => onOpen(tile)}
              android_ripple={{ color: p.hover }}
              style={[styles.rootRow, corners.control]}
            >
              <Glyph name={tile.glyph} color={p.textMuted} />
              <Text style={[styles.label, { color: p.text }]} numberOfLines={1}>
                {t(tile.label)}
              </Text>
              <Pointing forward color={p.textMuted} size={12} />
            </Press>
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * The navigation beside the page on a wide window, scrolling on its own so it
 * stays in reach on a long page. Each row owns the rainbow position of its
 * place in the list, counted across the groups.
 */
export function SettingsColumn({
  groups,
  shown,
  onPick,
}: {
  groups: SettingsGroup[];
  shown: TileId;
  onPick: (id: TileId) => void;
}) {
  const { t } = useT();
  const { p, corners, selection } = useTheme();
  let rank = 0;
  return (
    <ScrollView
      style={styles.column}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.columnInside}
      accessibilityLabel={t("nav.settings")}
    >
      {groups.map((group, g) => (
        <View key={group.title} accessibilityRole="list">
          <Text style={[styles.groupTitle, g === 0 ? styles.firstTitle : null, { color: p.textMuted }]}>{t(group.title)}</Text>
          {group.tiles.map((tile) => {
            const on = tile.id === shown;
            const chosen = selection(rank++);
            return (
              <Press
                key={tile.id}
                accessibilityRole="button"
                accessibilityState={on ? { selected: true } : {}}
                onPress={() => onPick(tile.id)}
                android_ripple={{ color: p.hover }}
                style={[styles.columnRow, corners.control, on ? { backgroundColor: chosen.ground } : null]}
              >
                <Glyph name={tile.glyph} color={on ? chosen.glyph : p.textMuted} />
                <Text style={[styles.label, on ? { color: chosen.ink, fontWeight: "600" } : { color: p.textSub }]} numberOfLines={1}>
                  {t(tile.label)}
                </Text>
              </Press>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

/** Whether the page on screen was opened from the root of the settings, which a back link then leads to. */
export function useFromSettings(): boolean {
  const nav = useContext(NavigationContext);
  const route = useContext(NavigationRouteContext);
  const { wide } = useFrame();
  if (wide || !nav || !route) return false;
  const routes = nav.getState()?.routes ?? [];
  const at = routes.findIndex((r) => r.key === route.key);
  return at > 0 && routes[at - 1]?.name === "SettingsHome";
}

/** The back link a settings page starts with on a phone, named for the settings it leads back to. */
export function SettingsBack() {
  const { t } = useT();
  const { p, corners } = useTheme();
  const nav = useContext(NavigationContext);
  if (!useFromSettings()) return null;
  return (
    <Press
      accessibilityRole="link"
      onPress={() => nav?.goBack()}
      android_ripple={{ color: p.hover }}
      hitSlop={8}
      style={[styles.back, corners.control]}
    >
      <Pointing forward={false} color={p.textSub} size={14} />
      <Text style={[styles.backText, { color: p.textSub }]}>{t("nav.settings")}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  turned: { transform: [{ scaleX: -1 }] },
  // A card's room above it, as every first card on a page has.
  root: { gap: space.sm, marginTop: space.xxl - space.md },
  group: { padding: space.xs / 2 },
  groupTitle: { fontSize: text.meta, fontWeight: "600", lineHeight: 16, paddingTop: 14, paddingHorizontal: 10, paddingBottom: space.xs },
  firstTitle: { paddingTop: 0 },
  rootTitle: { paddingTop: space.sm, paddingHorizontal: space.md, paddingBottom: 2 },
  rootRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: TOUCH, paddingHorizontal: space.md },
  label: { flex: 1, fontSize: text.body },
  // With the page's own room after it, 2rem between the list and the page.
  column: { width: NAV_COLUMN + NAV_GAP, flexGrow: 0 },
  // Its first title level with the first card's top edge.
  columnInside: { paddingStart: WIDE_ROOM, paddingEnd: NAV_GAP - WIDE_ROOM, paddingTop: pageTop(false) + space.xxl - space.md, paddingBottom: space.lg },
  columnRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36, paddingHorizontal: 10 },
  back: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 2,
    minHeight: 32,
    marginStart: -6,
    paddingStart: 6,
    paddingEnd: 10,
  },
  backText: { fontSize: text.body, fontWeight: "500" },
});
