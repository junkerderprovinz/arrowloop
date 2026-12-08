/** What asking for file access needs from Android, kept apart so the order can be tested. */
export type StorageWays = {
  /** Android's API level. */
  sdk: number;
  /** Shows the storage permission dialog and returns one answer per permission. */
  request(): Promise<string[]>;
  openStorageSettings(): Promise<void>;
  openAppSettings(): Promise<void>;
};

/**
 * Asks Android for file access. From Android 11 it is all-files access, which
 * only a settings page grants. Before that it is the ordinary storage
 * permission with its dialog, and once Android stops showing the dialog the
 * app's own settings page is the only place left to grant it.
 */
export async function askStorage(ways: StorageWays): Promise<void> {
  if (ways.sdk >= 30) return ways.openStorageSettings();
  const answers = await ways.request();
  if (answers.includes("never_ask_again")) await ways.openAppSettings();
}
