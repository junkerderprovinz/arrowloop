import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { api } from "./api";
import { engine } from "./engine";
import { useT } from "./i18n";
import { refusalText } from "./pairing";
import { space, text } from "./theme";
import { Body, Button, Section, useTheme } from "./ui";

/**
 * This install's key for a backup, as on the web's Security tile. The phone's
 * engine has no password, so the phone's own lock stands in front of the key
 * where there is one.
 */
export function AppKeySection({ hue }: { hue: number }) {
  const { t } = useT();
  const { p } = useTheme();
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [said, setSaid] = useState("");

  async function show() {
    setSaid("");
    const locked = await engine.hasDeviceLock().catch(() => false);
    if (locked && !(await engine.confirmDeviceLock(t("appKey.title"), t("appKey.hint")).catch(() => false))) return;
    setBusy(true);
    try {
      setKey((await api.showKey()).key);
    } catch (e) {
      setSaid(refusalText(t, e));
    } finally {
      setBusy(false);
    }
  }

  function hide() {
    setKey(null);
    setCopied(false);
  }

  return (
    <Section title={t("appKey.title")} hint={t("appKey.hint")} hue={hue}>
      <Body>{t("appKey.move")}</Body>
      {key ? (
        <>
          <Text selectable style={[styles.key, { color: p.text }]}>
            {key}
          </Text>
          <View style={styles.actions}>
            <Button label={t("common.close")} labelKey="common.close" glyph="IconClose" onPress={hide} />
            <Button
              label={copied ? t("common.copied") : t("common.copy")}
              labelKey={copied ? "common.copied" : "common.copy"}
              glyph={copied ? "IconCheck" : "IconCopy"}
              onPress={() => void engine.copy(key).then(() => setCopied(true), () => {})}
            />
          </View>
        </>
      ) : (
        <Button label={t("appKey.show")} labelKey="appKey.show" busy={busy} onPress={() => void show()} />
      )}
      {said ? <Body>{said}</Body> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  key: { fontFamily: "monospace", fontSize: text.body },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
