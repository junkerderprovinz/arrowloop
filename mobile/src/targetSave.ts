import { type ClientHalf, unpairedClient } from "../../web/src/lib/clientPair.ts";

/** The engine's calls the target form saves with. */
export interface TargetCalls {
  addRemote: (body: { label: string; type: string; settings: Record<string, string> }) => Promise<{ saved: string }>;
  saveRemote: (
    id: string,
    body: { label: string; type: string; settings: Record<string, string> },
  ) => Promise<{ saved: string }>;
}

/**
 * A form the target cannot be saved from, as the sentence to show under the
 * field: the name, or the half of an OAuth client named by field.
 */
export type Refusal =
  | { key: "targets.nameNeeded" | "targets.nameTaken"; vars?: Record<string, string> }
  | { key: "targets.clientPair"; field: ClientHalf };

/**
 * Saves the target form: a new target under the name typed, which the engine
 * makes an id from, and an edit under the id the target has, so a rename
 * changes that target and leaves no copy behind. Answers the id, or why the
 * name was refused; any other failure is thrown.
 */
export async function saveTarget(
  calls: TargetCalls,
  existing: string | undefined,
  typed: string,
  form: { type: string; settings: Record<string, string>; needsToken?: boolean },
): Promise<{ saved: string } | { refused: Refusal }> {
  const label = typed.trim();
  if (!label) return { refused: { key: "targets.nameNeeded" } };
  const half = unpairedClient(form, form.settings);
  if (half) return { refused: { key: "targets.clientPair", field: half } };
  const body = { type: form.type, settings: form.settings, label };
  try {
    const done = existing ? await calls.saveRemote(existing, body) : await calls.addRemote(body);
    saves.set(done.saved, savesOf(done.saved) + 1);
    return done;
  } catch (e) {
    if ((e as { code?: string }).code === "target-name-taken") {
      return { refused: { key: "targets.nameTaken", vars: { name: label } } };
    }
    throw e;
  }
}

const saves = new Map<string, number>();

/** How often the target with this id was saved from this app since it started. */
export function savesOf(id: string): number {
  return saves.get(id) ?? 0;
}
