import { DEFAULT_ACCENT, contrastOn, resolveAccent } from "../../web/src/lib/appearance.ts";
import { stoneOf } from "../../web/src/lib/oklab.ts";
import type { Appearance } from "./settings";
import { HOVER_CHROMA, RAMPS, stoneStep, type Step } from "./stone.ts";

// What StartJobActivity and RemoteActivity need to draw the app's look without
// React Native. They cannot read AsyncStorage, so the screens hand it over through the engine
// module whenever the appearance changes.

export interface Tone {
  accent: string;
  /** The text on the accent. */
  ink: string;
  background: string;
  surface: string;
  hover: string;
  text: string;
  textSub: string;
}

export interface PluginLook {
  theme: Appearance["theme"];
  oled: boolean;
  lock: boolean;
  /** The card radius in dp. */
  radius: number;
  leaf: boolean;
  /** Both looks, since the picker follows the phone when the theme is the system's. */
  light: Tone;
  dark: Tone;
}

export function pluginLook(
  a: Pick<Appearance, "theme" | "oled" | "accent" | "tone" | "toneStrength" | "lock" | "shape">,
  system: { light: string; dark: string } | undefined,
  radius: number,
): PluginLook {
  const tone = (scheme: "light" | "dark"): Tone => {
    const accent = resolveAccent(a.accent, system?.[scheme]) ?? DEFAULT_ACCENT;
    const ramp = RAMPS[scheme === "dark" && a.oled ? "oled" : scheme];
    const at = (step: Step | string) =>
      typeof step === "string" ? step : stoneStep(step, accent, a.tone, a.toneStrength);
    return {
      accent,
      ink: contrastOn(accent),
      background: at(ramp.background),
      surface: at(ramp.surface),
      hover: stoneOf(accent, ramp.hover, HOVER_CHROMA, Infinity),
      text: at(ramp.text),
      textSub: at(ramp.textSub),
    };
  };
  return {
    theme: a.theme,
    oled: a.oled,
    lock: a.lock,
    radius,
    leaf: a.shape === "leaf",
    light: tone("light"),
    dark: tone("dark"),
  };
}
