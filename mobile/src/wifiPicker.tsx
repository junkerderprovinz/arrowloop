import { useCallback, useEffect, useState } from "react";
import { Alert, AppState, PermissionsAndroid, StyleSheet, Text, View } from "react-native";
import { ButtonRow } from "./buttonRow";
import { engine, type WifiReading } from "./engine";
import { Field } from "./fields";
import { useT, type TranslationKey } from "./i18n";
import { space, text } from "./theme";
import { Body, Button, ConfirmButton, useTheme } from "./ui";
import { wifiAccessNote, type WifiStep, type WifiWords } from "./vpn";
import { withWifi } from "../../web/src/lib/jobNetwork";

const FINE = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
const COARSE = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
const BACKGROUND = PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION;

const requestAccess = async () => (await PermissionsAndroid.requestMultiple([FINE, COARSE]))[FINE];

/**
 * The wifi the phone is on and the way to be allowed to read it. Android names
 * the wifi only with location access, which is asked for once someone picks a
 * wifi and never by showing the list.
 */
export function useWifi() {
  const { t } = useT();
  const [reading, setReading] = useState<WifiReading | null>(null);

  const read = useCallback(async () => {
    const now = await engine.wifi().catch(() => null);
    if (now) setReading(now);
    return now;
  }, []);

  useEffect(() => {
    void read();
    // A permission or the location is changed in Android's settings, and the
    // page is shown again on the way back.
    const sub = AppState.addEventListener("change", (s) => s === "active" && void read());
    return () => sub.remove();
  }, [read]);

  // Android shows its own dialog only after ours has said why, and Google Play
  // asks for that before access in the background.
  const explained = (why: TranslationKey): Promise<boolean> =>
    new Promise((answer) =>
      Alert.alert(
        t("vpn.wifi.askTitle"),
        t(why),
        [
          { text: t("confirm.cancel"), style: "cancel", onPress: () => answer(false) },
          { text: t("vpn.wifi.askGo"), onPress: () => answer(true) },
        ],
        { cancelable: true, onDismiss: () => answer(false) },
      ),
    );

  const askForAccess = async () =>
    (await explained("vpn.wifi.ask")) && (await requestAccess()) === PermissionsAndroid.RESULTS.GRANTED;

  // A permission Android will not ask for again is given on the app's settings page.
  const take = async (step: WifiStep) => {
    if (step.act === "location") {
      await engine.openLocationSettings().catch(() => {});
      return;
    }
    const always = step.act === "always";
    if (!(await explained(always ? "vpn.wifi.askAlways" : "vpn.wifi.ask"))) return;
    const answer = always ? await PermissionsAndroid.request(BACKGROUND) : await requestAccess();
    if (answer === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) await engine.openAppSettings().catch(() => {});
    await read();
  };

  return { reading, read, askForAccess, take };
}

type Wifi = ReturnType<typeof useWifi>;

/** What keeps the phone from naming the wifi, with the step that helps, or else the wifi it is on. */
export function WifiNote({ wifi, listed, words }: { wifi: Wifi; listed: boolean; words?: WifiWords }) {
  const { t } = useT();
  const note = wifi.reading ? wifiAccessNote(wifi.reading, listed, t, words) : null;
  return (
    // Kept mounted, since TalkBack announces a live region when its text changes.
    <View accessibilityLiveRegion="polite" style={styles.note}>
      {note ? <Body>{note.said}</Body> : null}
      {note?.step ? (
        <ButtonRow>
          <Button label={t(note.step.label)} labelKey={note.step.label} onPress={() => void wifi.take(note.step!)} />
        </ButtonRow>
      ) : null}
    </View>
  );
}

/** A list of wifis by name: each with its Remove, then a field for another and the one the phone is on. */
export function WifiNames({
  wifi,
  list,
  onChange,
}: {
  wifi: Wifi;
  list: string[];
  onChange: (next: string[]) => Promise<void> | void;
}) {
  const { t } = useT();
  const { p } = useTheme();
  const { reading } = wifi;
  const [typed, setTyped] = useState("");

  const add = async () => {
    await onChange(withWifi(list, typed));
    setTyped("");
    if (reading?.access === "none") await wifi.askForAccess();
    await wifi.read();
  };

  const addCurrent = async () => {
    if (reading?.access === "none" && !(await wifi.askForAccess())) return;
    const now = await wifi.read();
    if (now?.name) await onChange(withWifi(list, now.name));
  };

  const addable = reading !== null && (reading.access === "none" || (reading.name !== "" && !list.includes(reading.name)));

  return (
    <>
      {list.map((name) => (
        <View key={name} style={styles.row}>
          <Text style={[styles.name, { color: p.text }]} numberOfLines={1}>
            {name}
          </Text>
          <ConfirmButton
            label={t("edit.remove")}
            labelKey="edit.remove"
            glyphOnly
            verb="remove"
            spoken={`${t("edit.remove")}: ${name}`}
            onConfirm={() => onChange(list.filter((x) => x !== name))}
          />
        </View>
      ))}
      <Field label={t("vpn.wifi.field")} hint={t("vpn.wifi.fieldHint")} value={typed} onChange={setTyped} />
      {/* The control that goes ahead sits on the right. */}
      <ButtonRow>
        <Button
          label={t("vpn.wifi.addCurrent")}
          labelKey="vpn.wifi.addCurrent"
          disabled={!addable}
          onPress={() => void addCurrent()}
        />
        <Button
          label={t("vpn.wifi.add")}
          labelKey="vpn.wifi.add"
          tone="accent"
          disabled={typed.trim() === "" || list.includes(typed.trim())}
          onPress={() => void add()}
        />
      </ButtonRow>
    </>
  );
}

const styles = StyleSheet.create({
  note: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.xs },
  name: { flex: 1, minWidth: 0, fontSize: text.body },
});
