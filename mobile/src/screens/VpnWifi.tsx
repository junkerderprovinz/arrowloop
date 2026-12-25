import { useRoute, type RouteProp } from "@react-navigation/native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { api } from "../api";
import { Refusal } from "../fields";
import { useT } from "../i18n";
import type { MoreStack } from "../nav";
import { Caption, Empty, Page, Section } from "../ui";
import { useWifi, WifiNames, WifiNote } from "../wifiPicker";
import { errorText } from "../../../web/src/lib/errorText";
import { tunnelName, type VpnState } from "../../../web/src/lib/vpn";

/**
 * The wifi networks on which a VPN's jobs connect directly, such as the one at
 * home. The list saves as it changes. While Android keeps the wifi's name back
 * every run goes through the VPN, which the page says.
 */
export function VpnWifi() {
  const route = useRoute<RouteProp<MoreStack, "VpnWifi">>();
  const { t } = useT();
  const { id } = route.params;
  const [vpn, setVpn] = useState<VpnState | null>(null);
  const wifi = useWifi();
  const [error, setError] = useState("");

  useEffect(() => {
    api.vpn().then(setVpn, (e) => setError(errorText(t, e)));
  }, [t]);

  const tunnel = vpn?.tunnels.find((x) => x.id === id);
  if (!vpn || !tunnel) return <Empty title={t("vpn.reading")} detail={error || undefined} />;
  const list = tunnel.trustedWifi ?? [];
  const name = tunnelName(tunnel, vpn.providers);

  const save = async (next: string[]) => {
    setError("");
    try {
      setVpn(await api.trustVpnWifi(id, next));
    } catch (e) {
      setError(errorText(t, e));
    }
  };

  return (
    <Page>
      <Caption>{t("vpn.wifi.hint", { name })}</Caption>
      <WifiNote wifi={wifi} listed={list.length > 0} />

      <Section title={name}>
        <WifiNames wifi={wifi} list={list} onChange={save} />
      </Section>

      <View accessibilityLiveRegion="polite">{error ? <Refusal text={error} /> : null}</View>
    </Page>
  );
}
