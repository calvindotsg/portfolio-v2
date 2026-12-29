/**
 * THE DESIGN SYSTEM AS FILES A PROGRAM READS. Each is a rendering, committed where a tool looks for it,
 * and `tests/design-system.test.ts` fails when the file and its source disagree (`pnpm test:update`
 * writes them again).
 *
 *   `DESIGN.md`, served as `/design.md`: the tokens as front matter, then the signed words of
 *   `src/content/design-doc.md`, for an agent that draws this site.
 *
 *   `design_tokens.json`: the same values as data. The training wiki's card tool reads its `colors`.
 *
 *   `design-lint.md`: what the design lint in `./gate` lets through.
 *
 * NO READING MAY ENTER ANY OF THEM: they are committed, and the nightly bot that moves the kilometres has
 * no toolchain to render them again. `tests/design-tokens-carry-no-reading.test.ts` holds that.
 */
import {readFileSync} from "node:fs"

import {DESIGN_PAGE, LINT_EXCEPTIONS, OMISSIONS, THEMING} from "../content/design"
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
    const brands = LINKS.filter((link) => BRAND_MARKS.includes(iconClass(link.logo)))
    const fromRemix = brands.filter((link) => link.logo.startsWith("ri:"))
    const remix = MARKS.filter((mark) => !BRAND_MARKS.includes(mark))
    return folded(
        `**Icons**: ${MARKS.length} ship and no others. Remix Icon: ${remix.map((m) => `\`${name(m)}\``).join(", ")}. `
        + `Brand marks: ${brands.map((link) => link.name).join(", ")}, in that order where they sit together; `
        + `${fromRemix.map((link) => `${link.name} is Remix Icon's \`${link.logo.replace("ri:", "")}\``).join(", ")}, `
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
