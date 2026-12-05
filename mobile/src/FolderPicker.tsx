import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { api } from "./api";
import { engine } from "./engine";
import { useT } from "./i18n";
import { Glyph } from "./glyphs";
import { appearance, setAppearance, useAppearance } from "./settings";
import { DIALOG } from "./layout";
import { softOn, space, text, TOUCH } from "./theme";
import { Body, Button, Caption, Empty, Press, Toggle, useKeyboardOverlap, useTheme } from "./ui";
import { pickTrouble, silentTarget, withPatience } from "../../web/src/lib/outOfReach";
import { targetLabel } from "../../web/src/lib/targetLabels";
import { storageRoot } from "../../web/src/lib/entryLabel";
import { fallbackFor, pickView, type Silent } from "./pickView";

/**
 * A dialog for choosing a folder on the phone or on a target instead of typing
 * its path. Targets stand above the phone's folders at the top level and open
 * like any folder.
 */
export function FolderPicker({
  visible,
  start,
  targets = [],
  within = "",
  onPick,
  onClose,
}: {
  visible: boolean;
  /** Where to begin; anything unusable starts at the top. */
  start?: string;
  /** Configured targets, offered above the folders at the top level. */
  targets?: string[];
  /** Where the picker stays: a target's top as `name:`, or empty for the phone and every target. */
  within?: string;
  onPick: (path: string) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const { p, corners, accent } = useTheme();
  const [at, setAt] = useState("");
  const [parent, setParent] = useState("");
  const [entries, setEntries] = useState<{ name: string; path: string }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [silent, setSilent] = useState<Silent>(null);
  // The folder being listed, named before it answers so the one just left
  // cannot pass for it. null while nothing is being opened.
  const [opening, setOpening] = useState<string | null>(null);
  /** The name of the folder being made, or null while none is. */
  const [naming, setNaming] = useState<string | null>(null);
  const keyboard = useKeyboardOverlap();
  const { hiddenFolders } = useAppearance();

  /**
   * Opens a folder and reports whether it could be read, and which target did
   * not answer where one did not. That target stays named while the picker
   * falls back.
   */
  const go = useCallback(async (path: string, keepSilent = false): Promise<{ read: boolean; silent?: string }> => {
    setBusy(true);
    setOpening(path);
    setError("");
    if (!keepSilent) setSilent(null);
    try {
      // The top lists the cards, and the app tells the engine which are in
      // only when it looks.
      if (!path) await engine.storageGranted();
      // Read from the store rather than the render, so a listing asked for
      // right after the switch flips already follows it.
      const answer = await withPatience(api.browse(path || undefined, appearance().hiddenFolders));
      setAt(answer.path ?? path);
      setParent(answer.parent ?? "");
      setEntries(answer.entries ?? []);
      return { read: true };
    } catch (e) {
      // The listing stays, so an unreadable folder does not jump back to the top.
      const id = silentTarget(path, e);
      if (id === undefined) setError(pickTrouble(path, e, t));
      else setSilent({ id, path });
      return { read: false, silent: id };
    } finally {
      setBusy(false);
      setOpening(null);
    }
  }, [t]);

  /**
   * Opens the folder above, or the top where that cannot be read: above the
   * app's own data lies a folder Android keeps closed, and the way to the
   * phone's shared folders would otherwise end there.
   */
  const climb = async () => {
    if (!(await go(parent)).read) await go(within);
  };

  /** Makes the folder and opens it, since it is usually the one about to be chosen. */
  const make = async () => {
    const name = (naming ?? "").trim();
    if (!name) return;
    setBusy(true);
    setError("");
    try {
      // The engine says where the folder landed, on the phone or on a target.
      const made = await api.makeDir(at, name);
      setNaming(null);
      await go(made.path);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Every open starts from the field's own value, on the phone or on a target,
  // and at the top of where it may go when that cannot be read.
  useEffect(() => {
    if (!visible) return;
    setNaming(null);
    void go(start || within).then(({ read, silent }) => {
      const back = read ? undefined : fallbackFor(start, within, silent);
      if (back !== undefined) void go(back, true);
    });
  }, [visible, start, within, go]);

  // Targets stand among the folders at the top level.
  const listed = entries.length + (at ? 0 : targets.length);
  const view = pickView({ at, opening, silent, busy, entries: listed });

  const row = (label: string, onPress: () => void, glyph: string) => (
    <Press
      key={label}
      onPress={onPress}
      android_ripple={{ color: p.hover }}
      style={[styles.row, corners.control]}
    >
      <Glyph name={glyph} color={p.textSub} size={18} />
      <Text style={[styles.rowText, { color: p.text }]} numberOfLines={1}>
        {label}
      </Text>
    </Press>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {/* Stands above the keyboard while a new folder is named. */}
      <Pressable
        ref={keyboard.ground}
        style={[styles.ground, { backgroundColor: p.scrim, paddingBottom: space.md + keyboard.covered }]}
        onPress={onClose}
      >
        {/* Swallows presses so a tap inside does not close the dialog. */}
        <Pressable
          style={[styles.card, { backgroundColor: p.surface, ...corners.card }]}
          onPress={() => {}}
        >
          <Body>{t("pick.title")}</Body>
          <Caption>{view.place || t("pick.roots")}</Caption>

          {silent && !busy ? (
            <View
              accessibilityRole="alert"
              style={[styles.silent, { backgroundColor: softOn(p.failInk, 0.15), ...corners.control }]}
            >
              <Text style={[styles.silentText, { color: p.text }]}>
                {t("pick.noAnswer", { target: targetLabel(silent.id) })}
              </Text>
              <Button
                label={t("pick.retry")}
                labelKey="pick.retry"
                wide={false}
                glyph="IconRetry"
                onPress={() => void go(silent.path)}
              />
            </View>
          ) : null}

          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {/* A target can take a while to answer, and the folder just left
                or an empty list would meanwhile pass for the answer. */}
            {busy ? (
              <View style={styles.busy}>
                <ActivityIndicator color={accent} size="small" />
                <Caption>{t("pick.loading")}</Caption>
              </View>
            ) : !view.list ? null : (
              <>
                {at && at !== within ? row(t("pick.up"), () => void climb(), "IconBack") : null}
                {/* Targets at the top level only, where they cannot pass for a subfolder. */}
                {!at
                  ? targets.map((name) =>
                      row(targetLabel(name), () => void go(`${name}:`), "IconTabStorage"),
                    )
                  : null}
                {/* The engine names the phone's own storage in English, while a
                    card keeps the name Android gives it. */}
                {entries.map((entry) =>
                  row(
                    storageRoot(entry.path) === "place.internalStorage" ? t("place.internalStorage") : entry.name,
                    () => void go(entry.path),
                    "IconFolder",
                  ),
                )}
                {!entries.length && !error ? <Empty nested glyph="IconFolder" title={t("pick.empty")} /> : null}
                {error ? <Caption>{error}</Caption> : null}
              </>
            )}
          </ScrollView>

          <Toggle
            label={t("pick.hidden")}
            value={hiddenFolders}
            onChange={(next) => {
              setAppearance({ hiddenFolders: next });
              if (at) void go(at);
            }}
          />

          {/* The top level lists storage volumes and targets, where no folder
              can be made. */}
          {at && naming === null ? (
            <Button
              label={t("pick.newFolder")}
              labelKey="pick.newFolder"
              disabled={busy}
              onPress={() => setNaming("")}
            />
          ) : null}
          {at && naming !== null ? (
            <View style={styles.naming}>
              <TextInput
                value={naming}
                onChangeText={setNaming}
                placeholder={t("pick.newFolder")}
                placeholderTextColor={p.textSub}
                autoFocus
                autoCapitalize="none"
                autoCorrect={false}
                onSubmitEditing={() => void make()}
                style={[
                  styles.name,
                  { backgroundColor: p.field, ...corners.control, color: p.text },
                ]}
              />
              <Button
                label={t("pick.create")}
                labelKey="pick.create"
                tone="accent"
                wide={false}
                disabled={!naming.trim() || busy}
                onPress={() => void make()}
              />
            </View>
          ) : null}

          <View style={styles.actions}>
            <Button label={t("pick.cancel")} labelKey="pick.cancel" onPress={onClose} />
            {/* Chooses the folder currently open, so there is none at the top. */}
            {at ? (
              <Button
                label={t("pick.choose")}
                labelKey="pick.choose"
                tone="accent"
                disabled={busy}
                onPress={() => onPick(at)}
              />
            ) : null}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ground: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.md,
  },
  card: { width: "100%", maxWidth: DIALOG, padding: space.md, gap: space.sm, maxHeight: "80%" },
  list: { flexGrow: 0 },
  busy: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: TOUCH, paddingHorizontal: space.md },
  silent: { gap: space.sm, padding: space.md, alignItems: "flex-start" },
  silentText: { fontSize: text.body },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: TOUCH,
    paddingHorizontal: space.md,
  },
  rowText: { flex: 1, fontSize: text.body },
  actions: { flexDirection: "row", gap: space.sm, justifyContent: "flex-end" },
  naming: { flexDirection: "row", gap: space.sm, alignItems: "center" },
  name: { flex: 1, minHeight: TOUCH, paddingHorizontal: space.md, fontSize: text.body },
});
