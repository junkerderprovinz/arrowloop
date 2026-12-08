/**
 * Whether a backup carries the install's key or the targets locked with a
 * password, which the restore then asks for. Older backups and other
 * programs' files carry neither.
 */
export function backupLocked(text: string): boolean {
  try {
    const backup = JSON.parse(text)
    return typeof backup?.appKey?.age === 'string' || typeof backup?.targets?.age === 'string'
  } catch {
    return false
  }
}

/** The backup password's button, which replaces a password already set rather than adding one. */
export function passwordButton(locked: boolean): 'autoBackup.passwordSave' | 'autoBackup.passwordReplace' {
  return locked ? 'autoBackup.passwordReplace' : 'autoBackup.passwordSave'
}
