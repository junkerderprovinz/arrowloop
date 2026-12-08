/** Whether Android asks for file access in a dialog, which it does before Android 11. */
const asksInDialog = (sdk: number) => sdk < 30;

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
  if (!asksInDialog(ways.sdk)) return ways.openStorageSettings();
  const answers = await ways.request();
  if (answers.includes("never_ask_again")) await ways.openAppSettings();
}

/** The keys that tell the user where Android grants file access on this version of it. */
export function accessWords(sdk: number) {
  return asksInDialog(sdk)
    ? ({
        hint: "phone.permissionHintDialog",
        askRun: "access.askRunDialog",
        askSaved: "access.askSavedDialog",
        button: "phone.allowAccess",
      } as const)
    : ({
        hint: "phone.permissionHint",
        askRun: "access.askRun",
        askSaved: "access.askSaved",
        button: "phone.openSettings",
      } as const);
}
