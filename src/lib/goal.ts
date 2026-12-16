/**
 * A GOAL AS THE SITE READS ONE: the shape a card is drawn from, the join from a sport to
 * how it is described, the clamp, and the derived list. The authored figures are in
 * `src/data/goals.ts`; this module is what the rest of the site imports.
 *
 * `uno.config.ts` READS THIS MODULE THROUGH unconfig/jiti RATHER THAN VITE, and that is a
 * standing constraint on what may ever be written here: no `import.meta.glob`, no
 * `astro:content`, no top-level `await`, and no `.astro` import — directly or through
 * anything this file pulls in. jiti has no `import.meta.glob`, so one reaching this graph
 * kills `astro build` and vitest itself, four lines of `glob is not a function` with no test
 * executed. The collector over `src/data/races/` is the module that constraint is really
 * about; the rule and the failure are written out above `EVENTS` in `src/data/races/index.ts`.
 */

/**
 * TYPE-ONLY, AND ONLY SO THE `{@link}`s BELOW RESOLVE — the same device, for the same
 * reason, as the import at the head of `src/content/races.ts`, where the argument is
 * written out. It MUST STAY `import type`: that module imports this one for real, so a
 * value import would close a cycle inside the graph `uno.config.ts` drags through jiti.
 */
import type {NEXT_RACE} from "../content/races"

import {RAW_GOALS} from "../data/goals"

/**
 * A goal card's way out is this site's own patch wall, not the service the figure came
 * from — and the absence of `website_url`, `cta_label` and `cta_logo` here is what that
 * decision looks like in the data.
 *
 * Each card used to carry a call to action pointing at `STRAVA_PROFILE_URL`, which is
 * module-private in `src/content/site.ts` and stays that way — the
 * same place the intro card's social link reaches, so the page spent three of its nine
 * controls on one destination a logged-out visitor cannot see. Both were removed. The
 * link that replaced them is a component rather than three fields on this type
 * (`components/EventsLink.astro`) because it is not a configured destination: the href
 * is derived from the goal's own `sport`, and its label from the goal's own name. There
 * is nothing for an editor to fill in, which is the point — see {@link NEXT_RACE} for
 * the strings, which are the only part a person edits.
 *
 * SETTLED 2026-07-28, so the earlier "what has NOT been decided is whether a goal card
 * should carry a link at all" is spent. It does. The budget question that paragraph
 * raised was real and was answered by measurement rather than by taste: the card gave a
 * line back to pay for it. Goal.astro records the arithmetic.
 */
export type Goal = {
    total_goal: number
    /** Clamped to `total_goal` — what the bar and the "x of y" line read. */
    current_progress: number
    /**
     * UNCLAMPED km, straight from the bot JSON, and what `projection.ts` reads.
     *
     * Be precise about why, because the obvious justification is wrong and was
     * written here first: it is NOT that the clamped figure would misreport a met
     * goal. `clampToGoal` is `min(raw, total_goal)`, and the projection's met test
     * is `>= total_goal`, so the two agree on every input — mutation-verified.
     *
     * The reason is that `current_progress` is a DISPLAY value. It exists so an
     * overshot year cannot push the bar past 100%, and arithmetic that reads a value
     * shaped for a progress bar inherits that shaping. The agreement above is a
     * coincidence of two facts that are free to move independently: the clamp's
     * formula, and the threshold the projection happens to compare against. Reading
     * the source figure means neither can be changed into a silent wrong answer, and
     * it is what lets a future "met, and 200 km past it" say the second half at all.
     */
    raw_progress: number
    /** null when there is no comparable figure — e.g. first year back at the sport */
    progress_last_year: number | null
    goal_name: string
    /**
     * The sport in as few letters as it can be said — "Ride", not "Cycling".
     *
     * It exists for THE BIB, and only for the bib: the sport is announced inside a 13rem
     * bib on a line that already carries a date and sometimes a status tag. `goal_name`
     * uppercased is what that line held first, and "CYCLING" wrapped it; there is no
     * room for the long word and no reason to spend it, because the icon beside this
     * is carrying the same meaning a second time.
     *
     * IT IS NOT THE WALL'S NAVIGATION WORD, and it was read that way once. The filter
     * chips took this field too, so the wall's own "where am I" control said RIDE while
     * the control that opened it, the page's heading and the URL all said cycling. A
     * space constraint that is real inside a bib does not transfer to a row with a line
     * to itself — the chips read `goal_name` now. Before reaching for this field, check
     * that the place you are putting it is short of room.
     *
     * It lives on the GOAL rather than beside the races themselves because the goal is
     * already the one place a sport is described — icon, unit, display name — and a
     * second table keyed by sport is how those descriptions start to disagree. See
     * {@link goalForSport}, which is the join every consumer should use.
     */
    short_name: string
    goal_logo: string
    measurable_unit: string
    /** Joins this goal to the races in `src/data/races/`. See {@link Sport}. */
    sport: Sport
}

/**
 * The join between a goal and a race, and the reason it is DERIVED rather than
 * declared.
 *
 * `Sport` is read off the literals in `RAW_GOALS` (`src/data/goals.ts`), so the set of legal
 * values is exactly the set of goals that exist. Declaring
 * `type Sport = "running" | "cycling"` independently would let the two drift: a
 * renamed goal would leave events pointing at a sport nothing renders, and the
 * mismatch is invisible — an event whose sport matches no goal contributes to no
 * projection and throws nothing.
 *
 * That derivation only works because `RAW_GOALS` is declared `as const satisfies`
 * rather than with a plain `: Goal[]` annotation. An annotation WIDENS the string
 * literals to `string`, and `Sport` would resolve to `string` — accepting every
 * typo while still type-checking. This is the load-bearing half of the pattern and
 * it looks like a style choice, so: do not "tidy" the declaration back to an
 * annotation. `pnpm check` runs in CI ahead of the tests and gates the deploy, so a
 * real type error here cannot reach production; a widened one is not a type error at all.
 */
export type Sport = typeof RAW_GOALS[number]["sport"]

/**
 * A year that overshoots its target is clamped here rather than in the bot
 * script, so `total_goal` in `src/data/goals.ts` stays the single place the number is
 * configured. The home page's year bar caps at 100% for the same reason.
 */
export const clampToGoal = (progress: number, total_goal: number): number => Math.min(progress, total_goal)

export const GOALS: Goal[] = RAW_GOALS.map((goal) => ({
    ...goal,
    raw_progress: goal.current_progress,
    current_progress: clampToGoal(goal.current_progress, goal.total_goal)
}))

/**
 * THE ONE JOIN FROM A SPORT TO HOW IT IS DESCRIBED — its icon, its display name and
 * its {@link Goal.short_name}.
 *
 * Every consumer that has a {@link Sport} in hand and needs to draw it goes through
 * here, and the patch wall is the reason it exists. The obvious alternative is a
 * literal map beside the races —
 *
 *     const SPORT_ICON = {cycling: "ri:riding-line", running: "ri:run-line"}
 *
 * — and it has a failure mode that is invisible in every direction that matters.
 * `uno.config.ts` safelists icon classes by reading LINKS, GOALS, CAREER, WELCOME,
 * FOOTER, NOW and PATCHES; it does not read the race list and has no reason to. So a
 * second table ships icon classes UnoCSS never generated a rule for: correct markup, correct
 * class token, and a mask box painted at zero size. Deriving from the goal means
 * the safelist already covers the wall — there is exactly one place a sport's icon
 * is named, and it is a place the config reads. (Read that list off `uno.config.ts` rather
 * than trusting it here — a copy of it went stale in the very commit that added `PATCHES`
 * to the safelist.)
 *
 * TOTAL BY CONSTRUCTION: {@link Sport} is `typeof RAW_GOALS[number]["sport"]`, so the
 * only values the type admits are the sports of goals that exist, and {@link GOALS}
 * is an unfiltered 1:1 map of `RAW_GOALS`. The `find` therefore cannot miss for any
 * value the compiler will pass it.
 *
 * BUT THE TYPE IS THE ONLY THING SAYING SO, which is why this throws rather than
 * asserting non-null. A review of the patch wall put it as the premise resting on
 * something no gate enforces, and the useful half of that is true: nothing stops a
 * future edit adding a `.filter(…)` to the map above, at which point `Sport` admits a
 * value `GOALS` lacks. With `!` the caller then reads a property of `undefined` two
 * frames away; with the throw it fails at the line that knows what went wrong, and
 * `tests/content.test.ts` covers every sport so the totality is checked rather than
 * merely stated. The condition stays unreachable through the type — this is the
 * failure mode of an edit, not of an input.
 */
export const goalForSport = (sport: Sport): Goal => {
    const goal = GOALS.find((g) => g.sport === sport)
    if (goal === undefined) throw new Error(`goalForSport: no goal declares the sport "${sport}"`)
    return goal
}

/**
 * THE YEAR BLOCK'S LINE UNDER A BAR: the share in whole percent and what is left, in
 * tenths. Both are worked in integer tenths, because a float remainder is not the one the
 * reader can check: 5000 − 3735.2 is 1264.8000000000002, and ceiling that printed "1,264.9
 * km to go" under "3,735.2 / 5,000". The percent ROUNDS, as the picked mock does ("75%"
 * for 3,735.2 of 5,000), and is held at 99 while anything is left, so 599.6 of 600 never
 * reads "100% · 0.4 km to go". The remainder rounds UP to the tenth, so a positive one never
 * reads "0.0 km to go".
 */
export const soFarFigures = (done: number, target: number): {percent: number, leftTenths: number} => {
    const tenth = (n: number) => Math.round(n * 1e4) / 1e3
    const leftTenths = Math.max(0, Math.ceil(tenth(target) - tenth(done)))
    const percent = Math.round((done / target) * 100)
    return {percent: leftTenths > 0 ? Math.min(99, percent) : percent, leftTenths}
}
