/**
 * WHAT THE DESIGN SYSTEM MEANS. Not one value of it: no hex, no rem, no class.
 *
 * `/design` draws its samples with the components the site ships and takes its words from here.
 * The document for agents, `DESIGN.md` and `/design.md`, has its own words in
 * `src/content/design-doc.md`, because it was written and signed for a different reader. What the two
 * share is in this module: a token's role, a control's role and what the system leaves out.
 *
 * IF YOU ARE TYPING A VALUE THE BUILD COULD READ, IT DOES NOT BELONG HERE. `src/lib/palette.ts` reads
 * the colours out of the layout, `src/lib/icons.ts` holds the marks and `src/lib/shortcuts.ts` the
 * controls. A count is a value too: a sentence that needs one has a `{slot}` and the page fills it.
 *
 * `uno.config.ts` READS THE CONTENT MODULES THROUGH unconfig/jiti RATHER THAN VITE, so nothing here may
 * use `import.meta.glob`, `astro:content`, a top-level `await` or an `.astro` import, directly or
 * through what it pulls in. `src/data/races/index.ts` has the failure this causes.
 */

import {METADATA} from "./site"

/**
 * THE PAGE'S NAME, WORN THREE TIMES ON PURPOSE — the browser tab, the heading a reader
 * lands on, and the words on the link that reaches it. They are one constant because the
 * site already learned what happens when they are three strings: a goal card offered "My
 * cycling events" and the page that opened was headed "Cycling patches", so the vocabulary
 * broke at the click. `tests/build-output.test.ts` holds that pairing for the goal cards
 * and cannot see this one, which is exactly why it is made impossible here rather than
 * merely checked.
 */
const NAME = "How this site is drawn"

export const DESIGN_PAGE: {
    title: string
    heading: string
    link_label: string
    lede: string
    description: string
    index_label: string
    do_label: string
    dont_label: string
} = {
    title: `${NAME} — ${METADATA.name}`,
    heading: NAME,
    link_label: NAME,
    lede: "Every part on this page is the real one, drawn by the code that draws the site. It starts "
        + "with the finisher patch: the one object the look is built around.",
    description: "The colors, the type ramp, the controls and the marks this site is built from, "
        + "drawn live from the stylesheet it ships.",
    index_label: "Jump to a section",
    do_label: "Do",
    dont_label: "Don't",
}

/** THE THEMES, and the attribute that picks one. The design agent's brief prints it. */
export const THEMING: {
    heading: string
    lede: string
    /** The line to copy, with `{theme}` standing in for one of {@link THEMING.themes}. */
    example: string
    /**
     * THE ONLY TWO LEGAL VALUES, AND THE ONE PLACE IN THIS MODULE THAT NAMES SOMETHING THE
     * STYLESHEET ALSO NAMES. That makes it a second home, so it is gated rather than trusted:
     * `tests/design-system.test.ts` parses the `:root[data-theme=…]` block names out of the
     * built CSS and holds this list against them, both ways — the same treatment the mark
     * census gets. A third theme added to the layout and forgotten here is red.
     *
     * Ordered, and the order is what the page and the document render in. The first is the
     * one the site serves with no stored preference.
     */
    themes: readonly string[]
} = {
    heading: "Set data-theme, or nothing is styled",
    lede: "Every token is defined only under the two theme blocks, with no bare :root "
        + "fallback, so every color in a page without the attribute is invalid. Both themes "
        + "are equal citizens and every design has to work in each; light is what the site "
        + "serves by default. Put it on the root element:",
    example: `<html data-theme="{theme}">`,
    themes: ["light", "dark"],
}

/**
 * A TOKEN NOBODY WEARS SAYS SO. `tests/palette.test.ts` holds these words to exactly the tokens no page
 * of the build uses, so a role gains or loses them when a page changes.
 */
export const NOT_WORN_YET = "not worn by any page yet"

/** WHAT EACH COLOUR IS FOR, one line a token, in the order the layout declares them. */
export const TOKEN_ROLES: readonly {token: string, role: string}[] = [
    {token: "--background", role: "the page ground"},
    {token: "--card-background", role: "a card's plate, one step off the ground"},
    {token: "--card-border", role: "that plate's edge"},
    {token: "--shadow", role: "the offset plate cast by the portrait"},
    {token: "--accent", role: "what you can press: a focus ring, a hover"},
    {token: "--text", role: "body ink"},
    {token: "--progress-fill", role: `the marked region of a progress bar — ${NOT_WORN_YET}`},
    {token: "--progress-track", role: "the unmarked remainder of that bar"},
    {token: "--status-live", role: "the live indicator's dot"},
    {token: "--status-halo", role: "that dot's decorative pulsing halo"},
    {token: "--brand-ink", role: "a brand-colored glyph standing in for a word in prose"},
    {token: "--sport-ride", role: "the cycling mark where it sits on a card"},
    {token: "--sport-ride-on-ink", role: `the same mark on an ink-colored surface — ${NOT_WORN_YET}`},
    {token: "--sport-run", role: "the running mark on a card"},
    {token: "--sport-run-on-ink", role: `the same mark on ink — ${NOT_WORN_YET}`},
    {token: "--muted", role: "secondary text: dates, captions, legends"},
    {token: "--sport-swim", role: `the swimming figure and mark on a card — ${NOT_WORN_YET}`},
    {token: "--chart-ride", role: "a ride bar or dot in a chart"},
    {token: "--chart-run", role: "a run bar or dot in a chart"},
    {token: "--chart-swim", role: "a swim bar or dot in a chart, the same aqua as the figure"},
    {token: "--track", role: "the empty channel a chart bar is drawn in"},
    {token: "--run-track", role: `the run goal bar's own channel — ${NOT_WORN_YET}`},
    {token: "--swim-track", role: `the swim goal bar's own channel — ${NOT_WORN_YET}`},
    {token: "--patch-ground", role: "a finisher patch's own ground, the same in both themes"},
    {token: "--patch-ink", role: "the words on a finisher patch"},
    {token: "--patch-booked", role: "the hairline round a race that is not earned"},
]

/**
 * WHAT EACH REGION OF THE BRAND MARK'S BAR IS, IN WORDS: a browser tab has no room for them, and this
 * page has. They are tokens, not colours, so the page reads each value out of the stylesheet.
 */
export const MARK_REGIONS: readonly {token: string, says: string}[] = [
    {
        token: "--brand-ink",
        says: "The part of this year that has been ridden and run — the two goals' own "
            + "fractions, averaged so a strong year in the shorter sport is visible rather "
            + "than rounded away by the longer one.",
    },
    {
        token: "--progress-track",
        says: "The whole year, which is what the filled part is measured against. It is the "
            + "quieter of the pair in both themes, so the region that stands further from the "
            + "ground is always the one that has been earned.",
    },
]

export const MARK_SIZE_LABEL = "{size}px"

/**
 * The sentence that prints the figure. `{percent}` is substituted by the page from the same
 * function the mark itself is drawn from, so the words and the drawing cannot disagree.
 */
export const MARK_READING = "The bar on every mark above is at {percent}% today, and it moves "
    + "with the kilometres rather than with a redraw. The one exception is the icon file the "
    + "oldest browsers fall back to, which is a raster frozen at the proportion the mark was "
    + "designed at."

/** EACH KIND OF CONTROL, by its shortcut's own name, and what it is for. */
export const CONTROLS: readonly {name: string, role: string}[] = [
    {
        name: "text-link",
        role: "A link that is a run of words inside a sentence or a column of figures. A company "
            + "name under Work.",
    },
    {
        name: "chip",
        role: "The quiet surface, holding a label that names it in a word. For getting somewhere "
            + "and for setting a preference. Its label comes from data, so its box is floored rather "
            + "than pinned. Every item in a page header.",
    },
    {
        name: "chip-icon",
        role: "That same quiet surface holding one mark, for a member of a set where the marks "
            + "are the vocabulary, and for a preference. Its content is a glyph the design "
            + "picked the size of, so its box is pinned. The links under the name, and the theme "
            + "toggle.",
    },
]

/** THE ONE SAMPLE THAT IS INVENTED SAYS SO, on a page whose first line says every part is real. */
export const CARD_SPECIMEN_CAPTION = "The session on this card never happened. Every other "
    + "specimen here is the real thing; this one is invented, because a real session is a private "
    + "training record and publishing one to make a picture is a poor trade. What is real is "
    + "everything except the facts: the card has the layout of the posted ones, in these "
    + "tokens, and it fills every slot that layout has. "
    + "It stays in the light theme when the rest of this page changes, because a card is an "
    + "image and an image does not re-tone once it has been posted."

export type Section = {
    /** The industry's word where there is one: a heading is what a reader searches for. */
    heading: string
    lede: string
    rules?: readonly string[]
}

/**
 * THE PAGE, SECTION BY SECTION, in his signed words. A key is a public address, `#design-<key>`, so it
 * does not follow its heading when that changes.
 */
export const SECTIONS = {
    patch: {
        heading: "Finisher Patch",
        lede: "A race finished and earned. Black in both themes, the organiser's colours on the mark "
            + "and the thin edge (for BYD, red and blue), and the flag line in the flag's own colours.",
        rules: [
            "A finished race and a DNF share their figures and links. Results comes first, then "
                + "Strava. A race with no results page has no Results link.",
            "The runner or rider logo sits level with the middle of the whole title, however many "
                + "lines the title takes.",
        ],
    },
    mark: {
        heading: "Brand Mark",
        lede: "A sunrise over a bar. The bar fills as the year's two goals fill, so the mark changes "
            + "with the year.",
        rules: [
            "The one drawing the chart rules don't govern: a browser tab has no room to name the "
                + "bar's scale. Everywhere with room names it, as the legend above does.",
            "Never recolour it, and never put it where a control's own mark belongs.",
        ],
    },
    palette: {
        heading: "Colors",
        lede: "The main colours on what wears them, in both themes at once. Pick a colour by its job, "
            + "not its hex: in light, the accent, the brand ink and the live dot share one red, and "
            + "each is still its own token.",
        rules: [
            "Name a bar's scale in words before the bar or on the bar that sets the scale.",
            "Print the number as well as drawing it.",
            "Draw a value that doesn't exist yet as a gap, not a zero.",
        ],
    },
    type: {
        heading: "Typography",
        lede: "No webfont and no display face. Size, weight and space carry the order.",
        rules: ["Every size is in rem, so the page grows when you enlarge the text, up to 200%."],
    },
    controls: {
        heading: "Controls",
        lede: "Three kinds of control, all of them quiet.",
        rules: [
            "Hover needs a pointer: a phone never gets stuck on it.",
            "Focus is drawn on every device, apart from hover.",
            "A press snaps and holds until the page changes.",
            "Every boxed control is at least 44 px on both sides.",
        ],
    },
    icons: {
        heading: "Iconography",
        lede: "These {count} marks ship and no others. A mark takes its size from the words around it.",
        rules: [
            "Pair a mark with a word wherever the mark alone would be a guess.",
            "Give an icon-only control a name a screen reader can say.",
        ],
    },
    status: {
        heading: "Status Indicators",
        lede: "A dot with a halo, worn by the one thing happening now: the week in progress on the "
            + "training page.",
        rules: [
            "Put it after the name of the live thing, never before.",
            "The halo pulses 3 times, 1 second each, once the dot is on screen. Then it stops: it "
                + "draws the eye once.",
            "The halo carries nothing: with less motion asked for, it stays still and the dot says it "
                + "all.",
        ],
    },
    dos: {
        heading: "Do's and Don'ts",
        lede: "Five rules, each drawn on a real part, right and wrong.",
    },
    words: {
        heading: "Voice & Tone",
        lede: "Words are part of the design. A label is the name of the thing it opens.",
    },
    agents: {
        heading: "For agents and tools",
        lede: "The same design, written for readers that aren't people.",
    },
} as const satisfies Record<string, Section>

/**
 * SECTIONS THE PAGE NO LONGER HAS, BY THE KEY EACH WAS PUBLISHED UNDER, and the section that holds the subject now.
 * `#design-<key>` still lands: the page puts the old id on the part that answers it. Retire a section by moving its
 * key here, never by dropping it.
 */
export const RETIRED_SECTIONS = {
    data: "palette",
    states: "controls",
    access: "controls",
    card: "agents",
} as const satisfies Record<string, keyof typeof SECTIONS>

/** The words round the samples. A `{slot}` is filled from the build, so no figure is typed here. */
export const SAMPLES = {
    not_earned: "Not earned",
    booked: "Booked: the race is still to come.",
    dnf: "DNF: started, not finished. It keeps both accounts of the race.",
    ground: "Words on the page ground.",
    updated: "Updated {date}",
    live_wrong: "This month",
    wears_text: "--text on --background",
    wears_card: "--card-background, --card-border, --muted",
    wears_chart: "--chart-ride, --chart-run; no goal is a dashed outline",
    wears_mark: "--brand-ink on --progress-track; --status-live",
    all_tokens: "All {count} colour tokens, light and dark",
    ramp: "Size carries the order",
    answers: "How they answer",
    link_lead: "The year so far.",
    card: "The share card, drawn for the training log",
} as const

/** FIVE RULES, EACH DRAWN RIGHT AND WRONG. The page draws a sample for each key. */
export const PAIRS = {
    ground: {
        heading: "The patch ground",
        right: "Black ground in both themes. The organiser's colours go on the mark and the thin edge only.",
        wrong: "The organiser's colour flooding the ground. Every patch on a page would then wear a "
            + "different brand.",
    },
    outline: {
        heading: "An outline says why",
        right: "An outline means not earned. The word on it says which: Booked, DNF or Cancelled.",
        wrong: "An outline with no word. Booked, given up and called off all look the same.",
    },
    goal: {
        heading: "A goal is a mark on the bar",
        right: "The mark shows where the goal was. The words say how far past it you are.",
        wrong: "A full bar with no mark looks the same at {goal}\u00a0km and at {done}\u00a0km.",
    },
    link: {
        heading: "A link looks like a link",
        right: "An underline and an arrow: you can see it goes somewhere.",
        wrong: "A link drawn like the words around it. Nobody knows to press it.",
    },
    live: {
        heading: "One live dot",
        right: "One dot, after the name of the thing that is live.",
        wrong: "Two dots in one view, one before its name. It stops saying which thing is now.",
    },
} as const satisfies Record<string, {heading: string, right: string, wrong: string}>

/** WHAT THE SITE USED TO SAY, WHAT IT SAYS, AND WHY. */
export const VOICE: {
    before_label: string
    now_label: string
    rows: readonly {before: string, now: readonly string[], why: string}[]
} = {
    before_label: "Before",
    now_label: "Now",
    rows: [
        {
            before: "Patch wall",
            now: ["My training"],
            why: "The word for a finished race can't name the whole set: the set also holds races to come.",
        },
        {
            before: "Elapsed 3:44:25",
            now: ["Official 21.10 km · 3:30:59", "Recorded 22.45 km · 3:44:25"],
            why: "Each source keeps its own distance beside its own clock. Nothing you could divide mixes "
                + "the two.",
        },
        {
            before: "A theme button reading DARK",
            now: ["A sun or moon mark, named \"Dark theme\""],
            why: "A mark where the mark is the habit, and a name a screen reader can say. It is the toggle "
                + "in this page's header.",
        },
    ],
}

/** The files a program reads instead of this page, by the address each is served at. */
export const FOR_AGENTS: readonly {href: string, says: string}[] = [
    {href: "/design.md", says: "For coding and design agents: the rules in the DESIGN.md format, words first."},
    {href: "/design_tokens.json", says: "For tools: every colour, one value per theme."},
]

/**
 * WHAT THIS DESIGN SYSTEM LEAVES OUT, AND WHY EACH IS A DECISION. The DESIGN.md format carries typed
 * groups and an `omitted` key for the ones a system has no scale for. The names are the format's own.
 */
export const OMISSIONS: readonly {section: string, reason: string}[] = [
    {
        section: "typography",
        reason: "There is no webfont and no display face: the ramp is a handful of steps over the "
            + "system sans stack, and each step is drawn at its own size on the page this renders "
            + "from rather than restated as a measurement.",
    },
    {
        section: "spacing",
        reason: "There is no authored spacing scale. Space comes from the utility engine's own "
            + "steps and from gaps on flex and grid parents, so a scale written down here would "
            + "be an invention rather than a record.",
    },
    {
        section: "rounded",
        reason: "One radius, worn by the cards, and one two-pixel corner that is a bib's mark "
            + "rather than a measurement. Neither is a scale.",
    },
]

/**
 * WHAT THE DESIGN LINT IS TOLD TO LET THROUGH, AND WHY. `./gate` runs the design skill's static lint over
 * `dist/` with `design-lint.md` as its config, and `src/lib/design-doc.ts` renders that file from here. It
 * is a file of its own because `DESIGN.md` is for whoever draws the site, not for the lint.
 *
 * A COPY EXEMPTION IS FOR WORDS CALVIN WROTE HIMSELF, never a string a session wrote, and it exempts only
 * its own words. Each carries the record or commit that shows he wrote it.
 *
 * A WAIVER SWITCHES A RULE OFF FOR THE WHOLE SITE, because that is the only grain the lint has. So each
 * one says every place the rule fires today and why each is right. Prefer a fix to a waiver.
 */
export const LINT_EXCEPTIONS: {
    copy: readonly {words: string, why: string}[]
    waivers: readonly {rule: string, why: string}[]
} = {
    copy: [
        {
            words: "Cycling? Count me in! A long run? Anytime!",
            why: "the homepage quote, his own words: record 8846e15c wrote it, record 8fdadc07 "
                + "picked today's cut and record 9771183b cut it to this line for the rebuild",
        },
    ],
    waivers: [
        {
            rule: "S06",
            why: "a literal color outside the theme block is right in four places today. Print "
                + "draws black on white because paper is white in either theme (commit 17c1232). "
                + "A mask reads only alpha (commit 72f4b1e). `/design` prints the value of each "
                + "token as read from the layout (commit b3e4837). The utility engine's reset ships "
                + "its own. The finisher patch art adds a fifth: organiser colors, flag lines "
                + "and a black base, on his records 12451811, 04c4ea22 and c5104b1b",
        },
        {
            rule: "S16",
            why: "every color token sits under a data-theme block on purpose, since the inline "
                + "head script sets data-theme before first paint (commit dc2790c)",
        },
    ],
}
