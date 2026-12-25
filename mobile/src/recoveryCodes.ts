import type { EncryptionCodesAnswer } from "@glimstone/core/encryptionCard";

/**
 * GlimStone's onNewCodes over the engine's call: a password that did not do
 * goes back to the field, and any other failure is told in `say`'s words.
 */
export function codesFor(make: (current?: string) => Promise<{ codes: string[] }>, say: (e: unknown) => string) {
  return async (current?: string): Promise<EncryptionCodesAnswer> => {
    try {
      return (await make(current)).codes;
    } catch (e) {
      const { code } = e as { code?: string };
      if (code === "wrongPassword" || code === "throttled") return code;
      throw new Error(say(e));
    }
  };
}
