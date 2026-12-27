/**
 * THE SITE'S KINDS OF CONTROL, IN ONE PLACE, BECAUSE THEY HAVE TWO READERS: `uno.config.ts` composes
 * these into utility rules, and `src/lib/component-tokens.ts` publishes what each one resolves to.
 *
 * `uno.config.ts` READS THIS MODULE THROUGH unconfig/jiti RATHER THAN VITE, so nothing here, nor in
 * anything it imports, may use `import.meta.glob`, `astro:content`, top-level `await` or an `.astro`
 * file: one of those stops `astro build` and vitest before a test runs. This module imports nothing.
 *
 *   `text-link`     a link that is a run of words: a company name, the year block's way to the
 *                   training page, and the empty Next event block's way there.
 *   `chip-surface`  the quiet surface: a hairline at a fraction of the ink, a 2px corner, an opaque
 *                   ground. A base. Nothing wears it, so it ships no rule of its own.
 *   `chip`          that surface with a label. Every item in a page header.
 *   `chip-icon`     that surface with one mark: a member of a set, or a preference. The links under
 *                   the name, a deck's two buttons, the theme toggle.
 *
 * THERE IS NO SOLID OR RAISED BUTTON. There was one, for a card's single action, and the redesign
 * Calvin signed in December 2026 draws every way on as a text link or a card. `tests/control-geometry.test.ts`
 * fails if a shortcut casts a shadow again.
 */

/*
 * A CONTROL'S BOX IS DECLARED HERE, ONCE, AND NEVER CAPPED. Three older variants each let the box
 * follow its content or capped it, and nine controls came out as five sizes: a cap makes a control
 * smaller than its content and deforms it. A box is font-relative too, so a target grows with the
 * reader's text. `tests/control-geometry.test.ts` walks every rule in the sheet for a second one that
 * declares part of a box.
 *
 * A LABEL FLOORS ITS BOX AND A MARK PINS IT. A label comes from data and grows with the reader's text,
 * so `chip` has a minimum of 44px on both axes and may grow past it; `chip-icon` holds one mark whose
 * size the design picked, so it is exactly 44 by 44 and `shrink-0` keeps a flex parent from squeezing
 * it. 44 is WCAG 2.5.5, the enhanced target size. No automated check asks for more: Lighthouse dropped
 * its tap-target audit in v12, and axe measures 24.
 *
 * THE CHIP'S GROUND IS OPAQUE, because a chip can stand over a photograph and a transparent one would
 * draw a hairline box across it.
 *
 * `text-link` EXISTS BECAUSE LINKS WERE ONCE DRAWN EXACTLY LIKE THE TEXT BESIDE THEM: same colour, same
 * size, no line. Two friends reading on a phone, where no hover can happen, did not know they could be
 * pressed. The underline is the one cue that reaches them. Its position and thickness come from the
 * typeface, and its offset is in `em`, so it follows the size of the words. `self-start` keeps the
 * pressable box as wide as the words: a column flex container would otherwise stretch it across the
 * whole card.
 *
 * A PRESS IS DRAWN AT ONCE AND HELD UNTIL THE PAGE GOES. A touch reader has no hover, so `active:`
 * changes the ink, and `active:transition-none` beside it is required: the 300ms colour transition
 * would otherwise show a short tap a third of the change. After the finger lifts the next page can
 * take most of a second, so the script in `BasicLayout.astro` marks the link `data-leaving` and every
 * `data-[leaving]:` here is the twin of an `active:`. It is an attribute and not a class, because the
 * orphan gate in `tests/build-output.test.ts` reads a selector's first class and no element wears a
 * leaving class at build time.
 */
export const SHORTCUTS = {
    "text-link": "underline decoration-from-font underline-offset-[0.18em] self-start text-[var(--text)] hover:text-[var(--accent)] active:text-[var(--accent)] active:transition-none data-[leaving]:text-[var(--accent)] data-[leaving]:transition-none transition-colors duration-300 ease-in-out",
    "chip-surface": "border border-[color-mix(in_srgb,var(--text)_32%,transparent)] rounded-[2px] text-[var(--text)] bg-[var(--background)] no-underline cursor-pointer hover:text-[var(--accent)] hover:border-[var(--accent)] active:text-[var(--accent)] active:border-[var(--accent)] active:transition-none data-[leaving]:text-[var(--accent)] data-[leaving]:border-[var(--accent)] data-[leaving]:transition-none transition-colors duration-300 ease-in-out",
    "chip": "chip-surface inline-flex items-center gap-[0.4em] min-h-11 min-w-11 px-[0.7rem] py-[0.3rem] text-xs font-bold tracking-[0.1em] uppercase",
    "chip-icon": "chip-surface inline-flex items-center justify-center shrink-0 w-11 h-11",
}
