/** The heading a group of planned changes goes under, by the kind the engine names. */
export function kindKey(kind: string): "kind.copy" | "kind.move" | "kind.delete" | "kind.mkdir" | "kind.rmdir" | "kind.conflict" {
  switch (kind) {
    case "copy":
      return "kind.copy";
    case "move":
    case "relocate":
      return "kind.move";
    case "trash":
    case "delete":
      return "kind.delete";
    case "mkdir":
      return "kind.mkdir";
    case "rmdir":
      return "kind.rmdir";
    default:
      return "kind.conflict";
  }
}
