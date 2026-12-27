/**
 * THE DESIGN SYSTEM AS FILES A PROGRAM READS. Each is a rendering, committed where a tool looks for it,
 * and `tests/design-system.test.ts` fails when the file and its source disagree (`pnpm test:update`
 * writes them again).
 *
 *   `DESIGN.md`, served as `/design.md`: the tokens as front matter, then the signed words of
 *   `src/content/design-doc.md`, for an agent that draws this site.
 *
 *   `.design-sync/conventions.md`: a short brief for a design agent that holds an exported bundle and
 *   cannot open this repository. It goes into that agent's system prompt, so it has a length limit.
 *
 *   `design_tokens.json`: the same values as data. The training wiki's card tool reads its `colors`.
 *
 *   `design-lint.md`: what the design lint in `./gate` lets through.
 *
 * NO READING MAY ENTER ANY OF THEM: they are committed, and the nightly bot that moves the kilometres has
 * no toolchain to render them again. `tests/design-tokens-carry-no-reading.test.ts` holds that.
 */
import {readFileSync} from "node:fs"

import {CONTROLS, DESIGN_PAGE, LINT_EXCEPTIONS, NOT_WORN_YET, OMISSIONS, SECTIONS, THEMING, TOKEN_ROLES} from "../content/design"
import {LINKS} from "../content/site"
import {MARK_GEOMETRY, SIZE_LADDER} from "./brand-mark"
import {COMPONENT_TOKENS} from "./component-tokens"
import {BRAND_MARKS, MARKS, iconClass} from "./icons"
import {PALETTE, valueIn} from "./palette"

const DOC_SOURCE = "src/content/design-doc.md"

/** The two names the DESIGN.md format gives a palette's main and ground colours, as references to ours. */
const PALETTE_ALIASES: readonly (readonly [string, string])[] = [
    ["primary", "--accent"],
    ["neutral", "--background"],
]

const bullets = (lines: readonly string[]) => lines.map((line) => `- ${line}`).join("\n")

/** One paragraph broken into lines; `first` and `rest` are what each line starts with. */
function folded(text: string, first: string, rest = first, width = 84): string {
    const lines: string[] = []
    let line = first
    for (const word of text.split(" ")) {
        const room = line === first || line === rest
        if (!room && line.length + 1 + word.length > width) {
            lines.push(line)
            line = `${rest}${word}`
        } else {
            line += room ? word : ` ${word}`
        }
    }
    return [...lines, line].join("\n")
}

function colorTokens(): string[] {
    const key = (theme: string, token: string) => `${theme}-${token.replace(/^--/, "")}`
    const alias = ([role, token]: readonly [string, string]) => {
        if (!PALETTE.some((t) => t.token === token)) {
            throw new Error(`src/lib/design-doc.ts points the ${role} alias at ${token}, which the stylesheet no `
                + "longer defines. The DESIGN.md format refuses a reference to a key that is not there.")
        }
        return `  ${role}: "{colors.${key(THEMING.themes[0]!, token)}}"`
    }
    return [
        "colors:",
        ...PALETTE_ALIASES.map(alias),
        ...THEMING.themes.flatMap((theme) =>
            PALETTE.map((values) => `  ${key(theme, values.token)}: "${valueIn(values, theme)}"`)),
    ]
}

function frontMatter(): string {
    return [
        "---",
        `name: "${DESIGN_PAGE.heading}"`,
        `description: "${DESIGN_PAGE.description}"`,
        ...colorTokens(),
        "components:",
        ...Object.entries(COMPONENT_TOKENS).flatMap(([name, tokens]) => [
            `  ${name}:`,
            ...Object.entries(tokens).map(([token, value]) => `    ${token}: "${value}"`),
        ]),
        "omitted:",
        ...OMISSIONS.flatMap(({section, reason}) => [
            `  - section: ${section}`,
            "    reason: >-",
            folded(reason, "      ", "      ", 90),
        ]),
        "---",
    ].join("\n")
}

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]

/** Every mark by name, from the census, so the document cannot list one the site does not ship. */
function iconList(): string {
    const name = (mark: string) => mark.replace(/^i-(ri|simple-icons)-/, "")
    // a link is named for what it opens, "Github Profile", and a mark for its brand
    const brand = (link: {name: string}) => link.name.replace(/ Profile$/, "").replace("Github", "GitHub")
    const brands = LINKS.filter((link) => BRAND_MARKS.includes(iconClass(link.logo)))
    const fromRemix = brands.filter((link) => link.logo.startsWith("ri:"))
    const remix = MARKS.filter((mark) => !BRAND_MARKS.includes(mark))
    return folded(
        `**Icons**: ${MARKS.length} ship and no others. Remix Icon: ${remix.map((m) => `\`${name(m)}\``).join(", ")}. `
        + `Brand marks: ${brands.map(brand).join(", ")}, in that order where they sit together; `
        + `${fromRemix.map((link) => `${brand(link)} is Remix Icon's \`${link.logo.replace("ri:", "")}\``).join(", ")}, `
        + `the other ${COUNT_WORDS[brands.length - fromRemix.length]} are Simple Icons. A mark takes its size from the text `
        + "around it, and is paired with a word wherever the mark alone would be a guess.",
        "- ", "  ", 100)
}

/** `DESIGN.md` and `/design.md`. */
export function renderDesignDoc(): string {
    const prose = readFileSync(DOC_SOURCE, "utf8")
    if (prose.split("{icons}").length !== 2) throw new Error(`${DOC_SOURCE} must have one {icons} line to fill.`)
    return `${frontMatter()}\n\n${prose.replace("{icons}", iconList)}`
}

/** The lines of one group of the document's own guardrails, "Do" or "Don't", without the first word. */
export function guardrails(group: "Do" | "Don't"): string[] {
    const list = readFileSync(DOC_SOURCE, "utf8").split("## Do's and Don'ts\n")[1] ?? ""
    return [...list.matchAll(/^- (Do|Don't) ([\s\S]*?)(?=\n- |\n*$(?![\s\S]))/gm)]
        .filter((m) => m[1] === group)
        .map((m) => m[2]!.replace(/\s+/g, " ").replace(/^./, (c) => c.toUpperCase()))
}

/** `.design-sync/conventions.md`. It names no file of this repository: its reader has no copy of one. */
export function renderAgentBrief(): string {
    return [
        "# calvin.sg — building with this system",
        "",
        "**Colors, controls and marks** — the source is Astro, so there is nothing to mount.",
        "The token table and the class list are complete; every other list is a guardrail.",
        "",
        `## ${THEMING.heading}`,
        "",
        THEMING.lede,
        "",
        ...THEMING.themes.map((theme) => `    ${THEMING.example.replace("{theme}", theme)}`),
        "",
        `## ${SECTIONS.palette.heading}`,
        "",
        "| Token | Role |",
        "|---|---|",
        ...TOKEN_ROLES.filter(({role}) => !role.includes(NOT_WORN_YET))
            .map(({token, role}) => `| \`${token}\` | ${role} |`),
        "",
        "## The stylesheet is a closed set",
        "",
        "**No utility engine runs here.** These classes came from the source site's markup and",
        "shipped as static CSS, so one that site never used does not exist: the stylesheet is the",
        "only authority on what a class does, and it restates both themes' tokens above its rules.",
        "",
        `Guaranteed present: ${CONTROLS.map((c) => `\`${c.name}\``).join(", ")}, \`sr-only\`,`,
        "`break-anywhere`, the mark classes, and a reset over a system sans stack.",
        "",
        `## ${SECTIONS.controls.heading}`,
        "",
        ...CONTROLS.map(({name, role}) => `- **\`${name}\`** — ${role}`),
        "",
        `## ${SECTIONS.icons.heading}`,
        "",
        `${MARKS.length} marks ship and no others, each a \`.i-\` class sized with \`font-size\`.`,
        "",
        "The brand mark is a file: fetch `/brand/mark.svg`, never redraw it.",
        "",
        "## Don't",
        "",
        bullets(guardrails("Don't")),
        "",
    ].join("\n")
}

/** `design-lint.md`. The lint reads the two headings by name. */
export function renderLintSettings(): string {
    return [
        "# Design lint settings",
        "",
        "Generated from `src/content/design.ts`. The design lint row of `./gate` reads this file.",
        "",
        "## Copy exemptions",
        "",
        "Words Calvin wrote himself, which the design lint's copy rule lets through. Each exempts only",
        "its own words, and each names the record or commit that shows he wrote it.",
        "",
        bullets(LINT_EXCEPTIONS.copy.map(({words, why}) => `"${words}" — ${why}.`)),
        "",
        "## Waivers",
        "",
        "Lint rules switched off for the whole site, each with every place it fires today and why.",
        "",
        bullets(LINT_EXCEPTIONS.waivers.map(({rule, why}) => `${rule}: ${why}.`)),
        "",
    ].join("\n")
}

/**
 * `design_tokens.json`. Its shape is a contract with a reader outside this repository, so a key may be
 * added and none renamed. The brand mark's GEOMETRY is here and its fill is not: the fill is a reading.
 */
export function renderDesignTokens(): string {
    return `${JSON.stringify({
        name: DESIGN_PAGE.heading,
        description: DESIGN_PAGE.description,
        colors: Object.fromEntries(THEMING.themes.flatMap((theme) =>
            PALETTE.map((values) =>
                [`${theme}-${values.token.replace(/^--/, "")}`, valueIn(values, theme)] as const))),
        components: COMPONENT_TOKENS,
        brandMark: {geometry: MARK_GEOMETRY, sizes: SIZE_LADDER},
        omitted: OMISSIONS,
    }, null, 2)}\n`
}
