/**
 * The name a new job takes from a side: the last folder of its path, as
 * "Pictures" for "D:/Pictures", "nas:home/Pictures" or "/mnt/user/Pictures".
 * Empty for a bare drive or a target's root, which name no folder.
 */
export function folderName(path: string): string {
  const last = path.trim().replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? ''
  return last.slice(last.lastIndexOf(':') + 1)
}
