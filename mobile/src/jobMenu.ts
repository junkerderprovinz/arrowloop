import type { TranslationKey } from "./i18n";

export type JobMenuId = "hold" | "open" | "edit" | "duplicate" | "preview" | "check" | "trashLeft" | "trashRight" | "delete";

export interface JobMenuEntry {
  id: JobMenuId;
  label: string;
  glyph: string;
}

/**
 * Everything a job offers besides Run now, which stays beside the More button
 * that holds these. In the list Open and Edit are there so they can be found,
 * and on the job's own page, which is both, they are left out. Delete comes
 * last with no line before it, as every entry is drawn.
 */
export function jobMenu(
  t: (key: TranslationKey) => string,
  job: { disabled?: boolean },
  sides: [upper: string, lower: string],
  where: "list" | "page",
): JobMenuEntry[] {
  const entries: (JobMenuEntry | null)[] = [
    // As on the web, Pause stops a run too.
    job.disabled
      ? { id: "hold", label: t("jobs.resume"), glyph: "IconPlay" }
      : { id: "hold", label: t("jobs.pause"), glyph: "IconPause" },
    where === "list" ? { id: "open", label: t("action.open"), glyph: "IconSync" } : null,
    where === "list" ? { id: "edit", label: t("action.edit"), glyph: "IconPencil" } : null,
    // The copy starts held; see jobCopy.data.ts.
    { id: "duplicate", label: t("edit.duplicate"), glyph: "IconCopy" },
    { id: "preview", label: t("jobs.preview"), glyph: "IconPreview" },
    { id: "check", label: t("jobs.check"), glyph: "IconCheck" },
    { id: "trashLeft", label: `${t("nav.trash")} · ${sides[0]}`, glyph: "IconTrash" },
    { id: "trashRight", label: `${t("nav.trash")} · ${sides[1]}`, glyph: "IconTrash" },
    { id: "delete", label: t("action.delete"), glyph: "IconTrash" },
  ];
  return entries.filter((entry): entry is JobMenuEntry => entry !== null);
}
