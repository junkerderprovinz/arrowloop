import { useEffect, useState, type ReactNode } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";

import { api } from "./api";
import { Glyph } from "./glyphs";
import { useT } from "./i18n";
import { hasPartners } from "./pairing";
import { appearance, setAppearance, useAppearance } from "./settings";
import { softOn, space, text } from "./theme";
import { Button, Press, useTheme } from "./ui";
import { MANUAL } from "../../web/src/lib/handbook";

export function closeNotice(id: string): void {
  const closed = appearance().closedNotices;
  if (!closed.includes(id)) setAppearance({ closedNotices: [...closed, id] });
}

export function reopenNotices(): void {
  setAppearance({ closedNotices: [] });
}

/** A note somebody reads once and may then close. Closed, it stays away on this phone under its key. */
export function Notice({ id, action, children }: { id: string; action?: ReactNode; children: string }) {
  const { t } = useT();
  const { p, corners } = useTheme();
  const { closedNotices } = useAppearance();
  if (closedNotices.includes(id)) return null;
  return (
    <View accessibilityRole="summary" style={[styles.notice, { backgroundColor: softOn(p.warnInk, 0.15), ...corners.card }]}>
      <View style={styles.body}>
        <Text style={[styles.text, { color: p.text }]}>{children}</Text>
        {action}
      </View>
      <Press onPress={() => closeNotice(id)} accessibilityRole="button" accessibilityLabel={t("common.close")} hitSlop={space.sm} style={styles.close}>
        <Glyph name="IconClose" color={p.textSub} size={16} />
      </Press>
    </View>
  );
}

/**
 * Tells a paired phone in the job editor that pairing moves no files, since
 * people who just paired two devices look for the other one among the sides.
 */
export function PairingMovesNoFiles() {
  const { t } = useT();
  const [paired, setPaired] = useState(false);
  useEffect(() => {
    let live = true;
    api.connect().then(
      (group) => live && setPaired(hasPartners(group)),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  if (!paired) return null;
  return (
    <Notice
      id="paired-no-files"
      action={
        <Button
          label={t("job.pairedNoFilesHow")}
          labelKey="job.pairedNoFilesHow"
          wide={false}
          onPress={() => void Linking.openURL(`${MANUAL}installing/#from-the-phone-to-a-computer`)}
        />
      }
    >
      {t("job.pairedNoFiles")}
    </Notice>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, padding: space.md },
  body: { flex: 1, alignItems: "flex-start", gap: space.sm },
  text: { fontSize: text.body },
  close: { padding: space.xs },
});
