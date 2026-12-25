// The text field and the row a control stands in ("A dropdown or a one-line
// field stands beside its label", rule 35).

/**
 * How wide a field is. `fill` takes its column. `short` holds a port or a time,
 * `medium` a word, `wide` a line of text, and `grow` takes what its row has left.
 */
export type FieldWidth = "fill" | "short" | "medium" | "wide" | "grow";

/** The class of a width, for a text field or any wrapper that carries one. */
export function fieldWidthClass(width: FieldWidth = "fill"): string {
  return width === "fill" ? "" : `glim-field--${width}`;
}

/** The classes of a text field or a text area. */
export function textFieldClass({ width, mono, area }: { width?: FieldWidth; mono?: boolean; area?: boolean }): string {
  return ["glim-input", area && "glim-input--area", mono && "glim-input--mono", fieldWidthClass(width)].filter(Boolean).join(" ");
}

/** Below this width a PathField's button shows its glyph alone and leaves the room to the path. */
export const PATH_ROOM_PX = 320;

const FIELD = 'input:not([type="hidden"]), textarea, [role="spinbutton"]';
const PRESSABLE = '[role="switch"], [role="checkbox"], .glim-select-trigger';

/**
 * What a click on a row's label does, as a real label would: a field takes the
 * focus and a switch flips. A selector stays as it is, since no one segment is
 * the row's.
 */
export function pressRowControl(row: HTMLElement): void {
  const control = row.querySelector<HTMLElement>(`${FIELD}, ${PRESSABLE}`);
  if (control?.matches(FIELD)) control.focus();
  else control?.click();
}

// What a press on a row's own ground leaves alone, since it has its own answer.
const OWN_PRESS = "button, a, input, textarea, select, label, [role], [tabindex], .glim-field-row-label, .glim-toggle-label";

/**
 * What a press anywhere on a row with a switch does: the switch flips, as a
 * settings row on a phone does. A press on a control of its own or on the
 * label, which pressRowControl answers, is left alone.
 */
export function pressRowSwitch(row: HTMLElement, target: EventTarget | null): void {
  const sw = row.querySelector<HTMLElement>('[role="switch"]');
  const own = target instanceof Element ? target.closest(OWN_PRESS) : null;
  if (sw && !(own && row.contains(own))) sw.click();
}

// The fields of a row that take the width their card's rows share, and those
// among them whose content cannot give way, such as a dropdown's longest choice
// or an address someone checks before copying it.
const SHARED_FIELD =
  ".glim-input:not(.glim-pin-cell), .glim-secret, .glim-select:not(.glim-select--hug), .glim-combobox, .glim-date, .glim-tags, .glim-copy, .glim-path, .glim-slider, .glim-num-wrap, .glim-time, .glim-rate:not(.glim-rate--timetable)";
const FIRM_FIELD = ".glim-copy, .glim-select, .glim-num-wrap, .glim-time, .glim-rate";
const FIXED_FIELD = ".glim-select--hug";

/** How narrow a text field may get, in rem, before the fields of its card go under their labels. */
const TEXT_ROOM_REM = 10;

const NEEDS_ROOM = "strip-room";
const stripRoom = new WeakMap<Element, number>();

/**
 * Tells the row around a selector how wide its labels stand side by side. The
 * row cannot measure that itself, since a strip short of room draws glyphs or
 * a dropdown.
 */
export function reportStripRoom(track: HTMLElement, px: number): void {
  if (stripRoom.get(track) === px) return;
  stripRoom.set(track, px);
  track.dispatchEvent(new Event(NEEDS_ROOM, { bubbles: true }));
}

interface RowReading {
  row: HTMLElement;
  /** The row's width without its label and the gap after it. */
  space: number;
  /** The width of the row. */
  width: number;
  /** What its controls want, and the least they work with. */
  want: number;
  need: number;
  /** What stands beside its one shared field, or null when the row shares no width. */
  beside: number | null;
}

// The computed width, since a window's scale-in shrinks the bounding box.
const widthOf = (el: Element) => Math.ceil(parseFloat(getComputedStyle(el).width));

function readRow(row: HTMLElement, room: number): RowReading | null {
  const [name, ...rest] = [...row.children] as HTMLElement[];
  const controls = rest.filter((c) => {
    const style = getComputedStyle(c);
    return style.display !== "none" && style.position !== "absolute" && style.flexBasis !== "100%";
  });
  const shared = controls.filter((c) => c.matches(SHARED_FIELD));
  if (!name || !(shared.length || controls.some((c) => stripRoom.has(c) || c.matches(FIXED_FIELD)))) return null;
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  // A field wider than the card widens its row past it.
  const width = Math.min(row.clientWidth, room);
  const own = name.style.cssText;
  name.style.cssText = "flex: none; width: max-content; white-space: nowrap";
  const space = width - widthOf(name) - gap;
  name.style.cssText = own;
  const widths = controls.map((c) => stripRoom.get(c) ?? widthOf(c));
  const all = widths.reduce((sum, w) => sum + w + gap, -gap);
  if (shared.length !== 1) return { row, space, width, want: 0, need: all, beside: null };
  const field = shared[0]!;
  const natural = widths[controls.indexOf(field)]!;
  const beside = all - natural;
  const least = field.matches(FIRM_FIELD) ? natural : Math.min(natural, TEXT_ROOM_REM * parseFloat(getComputedStyle(document.documentElement).fontSize));
  return { row, space, width, want: field.matches(".glim-field--grow") ? Infinity : all, need: beside + least, beside };
}

/**
 * Lays out the rows of one card: their fields share the width of the widest
 * beside their labels, and once one of them has no room there they all go
 * under their labels at full width.
 */
function layOutRows(scope: HTMLElement): void {
  const rows = ([...scope.children] as HTMLElement[]).filter((r) => r.matches(".glim-field-row") && r.clientWidth > 0);
  for (const r of rows) {
    r.removeAttribute("data-stacked");
    r.style.removeProperty("--field-row-w");
  }
  const { paddingLeft, paddingRight } = getComputedStyle(scope);
  const room = scope.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
  const read = rows.map((r) => readRow(r, room)).filter((r) => r !== null);
  if (!read.length) return;
  const sharing = read.filter((r) => r.beside !== null);
  const beside = Math.min(...sharing.map((r) => r.space));
  const width = Math.max(...sharing.map((r) => r.need), Math.min(beside, Math.max(...sharing.map((r) => r.want))));
  const stacked = read.some((r) => (r.beside === null ? r.need : width) > r.space);
  if (stacked) for (const { row } of read) row.setAttribute("data-stacked", "");
  else {
    // A row across two columns is wider than the rest, and its field still
    // starts where theirs do.
    const column = Math.min(...sharing.map((r) => r.width));
    for (const r of sharing) r.row.style.setProperty("--field-row-w", `${width + r.width - column - r.beside!}px`);
  }
}

const cards = new WeakMap<HTMLElement, { add: (row: HTMLElement) => void; drop: (row: HTMLElement) => void }>();

function watchCard(scope: HTMLElement) {
  const rows = new Set<HTMLElement>();
  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    // Rows that mount together are laid out once, before the next paint.
    queueMicrotask(() => {
      queued = false;
      layOutRows(scope);
    });
  };
  const sizes = new ResizeObserver(() => layOutRows(scope));
  const words = new MutationObserver(queue);
  sizes.observe(scope);
  scope.addEventListener(NEEDS_ROOM, queue);
  void scope.ownerDocument.fonts?.ready.then(queue);
  return {
    add(row: HTMLElement) {
      rows.add(row);
      sizes.observe(row);
      words.observe(row, { childList: true, characterData: true, subtree: true });
      queue();
    },
    drop(row: HTMLElement) {
      rows.delete(row);
      sizes.unobserve(row);
      queue();
      if (rows.size) return;
      sizes.disconnect();
      words.disconnect();
      scope.removeEventListener(NEEDS_ROOM, queue);
      cards.delete(scope);
    },
  };
}

/**
 * Watches a row and the rows beside it, those with the same parent, and lays
 * them out together at once and whenever their card or their words change
 * size. Returns the teardown.
 */
export function watchRowStack(row: HTMLElement): () => void {
  const scope = row.parentElement!;
  let card = cards.get(scope);
  if (!card) cards.set(scope, (card = watchCard(scope)));
  card.add(row);
  return () => card.drop(row);
}

/**
 * Grows a text area with its text where the browser cannot size a field by
 * its content. The stylesheet's lines from three to ten still bound it, and a
 * text area that keeps its corner grip keeps its height to the person.
 */
export function fitTextArea(area: HTMLTextAreaElement | null): void {
  if (!area || CSS.supports("field-sizing", "content") || getComputedStyle(area).resize !== "none") return;
  area.style.height = "auto";
  area.style.height = `${area.scrollHeight + area.offsetHeight - area.clientHeight}px`;
}
