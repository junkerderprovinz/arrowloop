/**
 * Whether a backup carries the install's key locked with a password, which
 * the restore then asks for. Older backups and other programs' files carry
 * none.
 */
export function backupLocked(text: string): boolean {
  try {
    return typeof JSON.parse(text)?.appKey?.age === 'string'
  } catch {
    return false
  }
}
