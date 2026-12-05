/** The install's key as a backup carries it: in the clear, or locked with age to a password. */
export type BackupKey = { plain?: string; age?: string };

/** A backup this app exported, which carries the engine's settings beside the jobs and the install's key. */
export interface OwnBackup {
  settings: unknown;
  config: unknown;
  /** Missing in a backup from a version that did not carry the key. */
  appKey?: BackupKey;
}

/** The file this app exports, with the key as the engine handed it out, locked or in the clear. */
export function ownBackupFile(settings: unknown, config: unknown, appKey: BackupKey | undefined): string {
  return JSON.stringify({ kind: "arrowloop-settings", version: 1, settings, config, appKey }, null, 2);
}

/** The backup in text, or null for any other file. */
export function ownBackup(text: string): OwnBackup | null {
  try {
    const backup = JSON.parse(text) as { kind?: string; settings?: unknown; config?: unknown; appKey?: BackupKey };
    return backup.kind === "arrowloop-settings" && backup.settings && backup.config
      ? { settings: backup.settings, config: backup.config, appKey: backup.appKey }
      : null;
  } catch {
    return null;
  }
}
