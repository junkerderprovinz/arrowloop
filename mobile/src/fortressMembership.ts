import { fortressStanding, SELF, type FortressInfo } from "../../web/src/lib/fortress.ts";
import { fill, type FortressText } from "./glimstone/fortressText.ts";

export type MembershipMoves = { leave: () => unknown; stepOut: () => unknown; rejoin: () => unknown };

export type MembershipRow = {
  label: string;
  hint: string;
  badge?: { label: string; tone: "ok" | "neutral" };
  /** `ask` makes it a confirm button that asks this on the first press. */
  button: { label: string; labelKey: string; ask?: string; onPress: () => unknown };
};

/**
 * The row of the phone's fortress card that says how ArrowLoop stands and
 * takes it out or back, as GlimStone's FortressPairing does on the web. Outside
 * a fortress there is none, since the card offers the phrase there. `paired`
 * names the devices whose pairing ends with a fortress joined by its own words.
 */
export function membershipRow(f: FortressInfo, text: FortressText, moves: MembershipMoves, paired = ""): MembershipRow | null {
  const app = { app: SELF.name };
  switch (fortressStanding(f)) {
    case "outside":
      return null;
    case "ownPhrase":
      return {
        label: text.leaveRow,
        hint: [fill(text.leaveBody, app), paired ? fill(text.leavePairing, { devices: paired }) : "", text.leaveBack].filter(Boolean).join("\n\n"),
        button: { label: text.leaveConfirm, labelKey: "pairing.leave", ask: text.stepOutAsk, onPress: moves.leave },
      };
    case "in":
      return {
        label: text.yourFortress,
        hint: fill(text.byDefault, app),
        badge: { label: text.inFortress, tone: "ok" },
        button: { label: text.leave, labelKey: "pairing.leave", ask: text.stepOutAsk, onPress: moves.stepOut },
      };
    case "steppedOut":
      return {
        label: text.yourFortress,
        hint: fill(text.byDefault, app),
        badge: { label: text.steppedOut, tone: "neutral" },
        button: { label: text.rejoin, labelKey: "pairing.join", onPress: moves.rejoin },
      };
  }
}
