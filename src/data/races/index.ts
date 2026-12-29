import type {RaceEvent} from "../../lib/race"

/**
 * THIS IS THE WHOLE CALENDAR, NOT THIS YEAR'S. Every race he has entered, in any year, stays here: the training pages
 * draw all of it, because a Finisher Patch is a thing you keep.
 *
 * SO A PAST RACE NEEDS NOTHING BUT ITS FACTS. `elapsed_time` and
 * `recordings` are both optional, so a race remembered without a recording is
 * a complete bib rather than a broken one — which is what makes filling in a back
 * catalogue a data edit and not a code change.
 *
 * RECORDING A RACE YOU HAVE JUST RUN IS A DATA EDIT TOO: `recordings` and `elapsed_time` together make it a patch on
 * the day (see `hasRecording` in projection.ts). Its kilometres reach the year's totals with the nightly fetch.
 *
 * ONE MODULE PER RACE, AND THE FILENAME CARRIES NO LOAD THE FIELD DOES NOT ALREADY CARRY.
 * Every sibling of this file is one race, named `YYYY-MM-DD-slug.ts` so a directory listing
 * reads as a calendar — and the sort below asks the `date` FIELD first, falling back to the
 * glob key only to settle two races on the SAME DAY. That tiebreak is the whole of what the
 * filename decides: it makes the order total, so `src/pages/llms.txt.ts`, which renders this
 * array in order into a shipped artifact, cannot print two same-day races in whichever order
 * the glob happened to hand them over. Ordering on the key ALONE is the thing to refuse —
 * that would make the name a second, unchecked copy of a fact the row already states, and a
 * row renamed without being re-dated would silently misorder the artifact.
 * `tests/data-contract.test.ts` holds the two in step from the other side, and holds this
 * array to date order so the sort cannot quietly be simplified away.
 *
 * THE GLOB IS WHY NOTHING MAY RE-EXPORT THIS MODULE FROM ANYTHING `uno.config.ts` IMPORTS.
 * That config's own import list is the census of which modules those are — read it there, and
 * follow it one hop further, since a module it imports drags in whatever IT imports. An
 * enumeration here was wrong twice: it named four when the graph reached six, and the two it
 * omitted are exactly the ones a reader would not guess, one of them reached only by way of
 * another. Those modules are loaded through unconfig/jiti rather than Vite, and jiti has no
 * `import.meta.glob` — a re-export drags this line into that graph and kills `astro build` and
 * vitest itself, four lines of `glob is not a function` with no test executed.
 */
const modules = import.meta.glob<{default: RaceEvent}>("./*.ts", {eager: true})

export const EVENTS: readonly RaceEvent[] = Object.entries(modules)
    .map(([key, m]) => [key, m.default] as const)
    .sort(([ka, a], [kb, b]) => a.date.localeCompare(b.date) || ka.localeCompare(kb))
    .map(([, race]) => race)
