// Every name GlimStone still ships but has deprecated, the one list the
// warnings and the drift check read. A name goes in the first major release
// after it is deprecated, and not before it has been deprecated through two
// minor releases ("Deprecating and removing" in the design language). A major
// rework removes an old name at once where glimstone-migrate rewrites it, and
// keeps it in REMOVED, so the drift check still finds it in an app.

export interface Deprecation {
  /** The release that deprecated it. */
  since: string;
  /** The major release that removes it. */
  removal: string;
  /** What to use instead, as a sentence. */
  use: string;
  /** A regular expression that finds a use in an app's source, where the name alone would not. */
  find?: string;
}

export interface Removal {
  /** The release that removed it. */
  removed: string;
  /** What to use instead, as a sentence. */
  use: string;
  /** A regular expression that finds a use in an app's source, where the name alone would not. */
  find?: string;
}

export const DEPRECATED: Record<string, Deprecation> = {};

// The stone ramp's steps under the names GlimStone 4 gave them, after the
// Carbon greys the ramp started from, beside the stone name of each. The
// Tailwind and Flutter names follow from the CSS ones.
const STONE_STEPS = [
  ["bg", "ground"],
  ["sidebar", "sidebar"],
  ["surface", "surface"],
  ["surface2", "surface2"],
  ["surface3", "surface3"],
  ["hover-raised", "hover-raised"],
  ["border", "border"],
  ["text", "text"],
  ["text-sub", "text-sub"],
  ["text-muted", "text-muted"],
] as const;

// The Tailwind utilities that take a colour, which is where an old theme name
// turns up in a class list.
const UTILITY = String.raw`(?<![\w-])(?:--color|bg|text|border(?:-[xytrblse])?|outline|ring(?:-offset)?|inset-ring|divide|fill|stroke|from|via|to|shadow|inset-shadow|drop-shadow|decoration|accent|caret|placeholder)`;

const camel = (name: string) => name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
const tailwindKey = (step: string) => (step === "bg" ? "background" : camel(step));
const dartName = (ramp: string, step: string) => ramp + camel(`-${step}`);

const IN_5 = { removed: "5.0.0" };

const stoneNames: Record<string, Removal> = Object.fromEntries(
  STONE_STEPS.flatMap(([carbon, stone]): [string, Removal][] => [
    [`--carbon-${carbon}`, { ...IN_5, use: `Use \`--stone-${stone}\`, the same colour under the stone ramp's name.`, find: String.raw`(?<![\w-])--carbon-${carbon}(?![\w-])` }],
    [
      `--color-carbon-${tailwindKey(carbon)}`,
      {
        ...IN_5,
        use: `Use \`--color-stone-${camel(stone)}\`: \`bg-stone-${camel(stone)}\` for \`bg-carbon-${tailwindKey(carbon)}\`, and so on for every utility.`,
        find: String.raw`${UTILITY}-carbon-${tailwindKey(carbon)}(?![\w-])`,
      },
    ],
    [`GlimTheme ${dartName("carbon", carbon)}`, { ...IN_5, use: `Use \`${dartName("stone", stone)}\`, the same colour under the stone ramp's name.`, find: String.raw`\b${dartName("carbon", carbon)}\b` }],
  ]),
);

// A state button is a wash under the hue's text, so its hover is the wash's.
// Swapping the solid hover alone would leave it on a solid fill.
const statusHovers: Record<string, Removal> = Object.fromEntries(
  ["ok", "fail", "warn"].flatMap((tone): [string, Removal][] => {
    const Tone = camel(`-${tone}`);
    return [
      [
        `--status-${tone}-hover`,
        { ...IN_5, use: `Move the button to the wash: \`--status-${tone}-wash\` under \`--status-${tone}-text\`, hovering to \`--status-${tone}-wash-hover\`.`, find: String.raw`(?<![\w-])--status-${tone}-hover(?![\w-])` },
      ],
      [
        `--color-status${Tone}Hover`,
        { ...IN_5, use: `Move the button to the wash: \`bg-status${Tone}Wash text-status${Tone} hover:bg-status${Tone}WashHover\`.`, find: String.raw`${UTILITY}-status${Tone}Hover\b` },
      ],
      [
        `GlimDerived status${Tone}Hover`,
        { ...IN_5, use: `Move the button to the wash: \`status${Tone}Wash\` under \`status${Tone}Text\`, hovering to \`status${Tone}WashHover\`.`, find: String.raw`(?<![\w-])status${Tone}Hover\b` },
      ],
    ];
  }),
);

// Sign-in words that no card reads, since an empty state is its glyph and its
// title alone (rule 55) and a password of any length is taken.
const signInWords: Record<string, Removal> = {
  "SignInTileText noneHint": { ...IN_5, use: "Drop it from every card. An empty state is its glyph and its title alone.", find: String.raw`\bnoneHint\s*:` },
  ...Object.fromEntries(
    ["needsPassword", "notLocal"].map((notice): [string, Removal] => [
      `SignInTileText ${notice}.reason`,
      { ...IN_5, use: "Drop it. The card shows the notice's title alone.", find: String.raw`\b${notice}\s*:\s*\{(?:[^{}]|\{[^{}]*\})*?\breason\s*:` },
    ]),
  ),
  "SignInTileText twoFactor.off": { ...IN_5, use: "Drop it. The empty state, `none`, says that two-factor is off.", find: String.raw`\btwoFactor\s*:\s*\{(?:[^{}]|\{[^{}]*\})*?\boff\s*:` },
  "SignInText tooShort": { ...IN_5, use: "Drop it. A password of any length is taken, and `shortHint` says when it is short.", find: String.raw`\btooShort\s*:` },
};

export const REMOVED: Record<string, Removal> = {
  ...stoneNames,
  "--carbon-hover": {
    ...IN_5,
    use: "Use `--hover`, the one hover (rule 21). It is a step of its own rather than the same colour, so look at the control after the move.",
    find: String.raw`(?<![\w-])--carbon-hover(?![\w-])`,
  },
  "--color-carbon-hover": {
    ...IN_5,
    use: "Use `--color-hover`, the one hover (rule 21): `hover:bg-hover` for `hover:bg-carbon-hover`. It is a step of its own rather than the same colour, so look at the control after the move.",
    find: String.raw`${UTILITY}-carbon-hover(?![\w-])`,
  },
  "GlimTheme carbonHover": {
    ...IN_5,
    use: "Use `hover` on `GlimDerived`, the one hover (rule 21). It is a step of its own rather than the same colour, so look at the control after the move.",
    find: String.raw`\bcarbonHover\b`,
  },
  ...statusHovers,
  ...Object.fromEntries(
    ["statusOkBg", "statusFailBg", "statusWarnBg", "statusWarnBgSoft"].map((name): [string, Removal] => [
      `GlimTheme ${name} argument`,
      { ...IN_5, use: `Drop the argument. \`${name}\` is a getter on \`GlimTokens\`, worked out from the state's solid, so set the solid instead.`, find: String.raw`\b${name}\s*:` },
    ]),
  ),
  "Selector pairsOnPhone": {
    ...IN_5,
    use: "Drop it. Every strip keeps to one row at every width.",
    find: String.raw`<Selector\b[^>]*?\s:?(?:pairsOnPhone|pairs-on-phone)\b`,
  },
  ".glim-avatar--hued": {
    ...IN_5,
    use: 'Use `glim-avatar--toned` with `--avatar-tone` set to one of `var(--chart-1)` to `var(--chart-8)`, as `avatarView()` writes it: the initials take the tone on a pale wash of it, and the accent stays for activity.',
    find: String.raw`\bglim-avatar--hued\b`,
  },
  ...signInWords,
};

/** The sentence a removed name is reported with. */
export function removalNote(name: string): string {
  const r = REMOVED[name]!;
  return `${name} went in GlimStone ${r.removed}. ${r.use}`;
}

const warned = new Set<string>();

/** The sentence a deprecated name is reported with. */
export function deprecationNote(name: string): string {
  const d = DEPRECATED[name]!;
  return `${name} is deprecated since GlimStone ${d.since} and goes in ${d.removal}. ${d.use}`;
}

/** Warns on the console the first time a page uses a deprecated name. */
export function warnDeprecated(name: string): void {
  if (warned.has(name)) return;
  warned.add(name);
  console.warn(deprecationNote(name));
}

/**
 * The deprecated custom properties a block of declarations reads. A property
 * it only declares is no use of it, so the aliases that keep an old name
 * working do not count.
 */
export function deprecatedReads(declarations: string): string[] {
  const reads: string[] = [];
  // Split by hand: a single regex over the block backtracks quadratically on a long run of dashes.
  for (const declaration of declarations.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0 || DEPRECATED[declaration.slice(0, colon).trim()]) continue;
    for (const [, name] of declaration.slice(colon + 1).matchAll(/var\(\s*(--[\w-]+)/g)) if (DEPRECATED[name!]) reads.push(name!);
  }
  return reads;
}

interface RuleLike {
  cssText: string;
  style?: { cssText: string };
  cssRules?: ArrayLike<RuleLike>;
  styleSheet?: SheetLike | null;
}

interface SheetLike {
  readonly cssRules: ArrayLike<RuleLike>;
}

function warnRules(rules: ArrayLike<RuleLike>): void {
  for (const rule of Array.from(rules)) {
    if (rule.style) deprecatedReads(rule.style.cssText).forEach(warnDeprecated);
    if (rule.cssRules) warnRules(rule.cssRules);
    if (rule.styleSheet) warnDeprecatedStyles([rule.styleSheet]);
  }
}

/** Warns once for each deprecated token the stylesheets read, in grouping rules and imports too. */
export function warnDeprecatedStyles(sheets: ArrayLike<SheetLike>): void {
  for (const sheet of Array.from(sheets)) {
    let rules: ArrayLike<RuleLike>;
    try {
      rules = sheet.cssRules;
    } catch {
      // A cross-origin sheet hides its rules from the page.
      continue;
    }
    warnRules(rules);
  }
}

/** Warns once for each deprecated class an element on the page carries. */
export function warnDeprecatedClasses(root: { querySelector(selector: string): unknown }): void {
  for (const name of Object.keys(DEPRECATED)) if (name.startsWith(".") && root.querySelector(name)) warnDeprecated(name);
}

let checking = false;

/**
 * Looks once for deprecated tokens and classes, after the page has loaded and
 * the browser is idle, so the walk through the stylesheets never holds up the
 * first frame.
 */
export function warnDeprecatedAfterLoad(): void {
  if (checking || typeof window === "undefined") return;
  checking = true;
  const check = () => {
    warnDeprecatedStyles(document.styleSheets);
    warnDeprecatedClasses(document);
  };
  const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(check) : setTimeout(check));
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}
