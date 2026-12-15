/**
 * THE HOME PAGE'S CARDS, IN THEIR OWN WORDS: the intro card's hero stack, the About card's
 * bullets, the two career entries, the open-source list that reaches no card at all, and
 * the Now card. Copy that belongs to no single card is next door in `src/content/site.ts`.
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
 * written out. `import type` MUST STAY `import type`: `verbatimModuleSyntax` is on, so a
 * value import here would be emitted, and `src/content/site.ts` already imports this
 * module for real — the pair would become a cycle inside the graph `uno.config.ts` drags
 * through jiti, whose failure names no source file.
 */
import type {METADATA, NEW_TAB_NOTICE} from "./site"
import type {GOALS} from "../lib/goal"

/**
 * `CAREER[0].job_name` IS THE SITE'S ONLY RECORD OF THE CURRENT JOB, and five surfaces derive from
 * it: the JSON-LD `jobTitle` in `BasicLayout.astro`, the `/llms.txt` blockquote and career line,
 * the intro card's h1 ({@link WELCOME}), and the page title ({@link METADATA.title}) — which also
 * feeds `og:title` and `twitter:title`. Change it here and every one of them moves.
 *
 * ONE THING IS NOT AUTOMATIC: the title has a width budget, so a longer job title can fail
 * `tests/content.test.ts` with a measured overflow. That is the gate working, not a bug — read
 * the note on {@link METADATA.title} before shortening anything to get past it.
 *
 * AND TWO SURFACES ARE NOT DERIVED AT ALL — they are typed copies, and a typed copy of this fact
 * has been wrong before. `README.md`'s lede says the job in prose; it is held to this value by a
 * gate in `tests/docs-drift.test.ts`, which also refuses a title from further down this list, so
 * that one fails loudly. `public/resume.pdf` says it TWICE, and only one of the two is reachable
 * from here. Its declared `/Title` — what a browser tab and a search result show for that URL — is
 * held to this value by `tests/content.test.ts`, which follows the trailer's `/Info` and refuses a
 * title from further down this list, the same way the README's gate does. Its BODY text is not:
 * measured, the title is absent from every inflated content stream in that file, so no check
 * written against the bytes can see a word of it and an external PDF tool is required. This note
 * used to say the whole file was out of reach, which drew a conclusion about the file from a
 * measurement of its body — the same over-broadening the gates here exist to catch.
 *
 * SO THE BODY IS STILL THE MAINTAINER'S, AND STILL OWED BY HAND on every re-export. As of the
 * 2026-08-14 revision it agrees with every field here — both titles and all four dates — having
 * disagreed on both titles and on this role's start month before it. That history is the point of
 * writing this down: the only way to know which way it currently sits is to look. `pdftotext
 * public/resume.pdf -` and read the section; grepping for a word two roles share returns the wrong
 * row, which is how the previous check got it backwards.
 */
export const CAREER: {
    company: string
    company_url: string
    description: string[]
    end_date: string
    job_name: string
    start_date: string
    icon: string
}[] = [{
    company: "HeyMax",
    company_url: "https://www.heymax.ai",
    description: [
        "Started as a community member, now an engineer turning your pain points into processes",
        "Built customer support and ops from scratch, growing towards 6 figure weekly active users"
    ],
    end_date: "Present",
    job_name: "Business Systems Analyst",
    start_date: "Aug 2023",
    icon: "ri:tools-line"
}, {
    company: "NCS Group",
    company_url: "https://www.ncs.co/en-sg/",
    description: [
        "I'm your solution when you hear users say 'I'm trying to do my job but your app is so buggy'",
        "I'm your Sherlock with data and logs to solve tricky technical problems"
    ],
    end_date: "Aug 2023",
    job_name: "Business Analyst",
    start_date: "Jun 2022",
    icon: "ri:search-line"
}]

/**
 * What he is building, for `/llms.txt` today and for the home page's Building block once the
 * redesign draws it. No page renders it yet.
 *
 * WHY IT LIVES HERE AND NOT IN `llms.txt` ITSELF. The file it feeds used to be a hand-written
 * `public/llms.txt`, and it drifted: it paraphrased the descriptions rather than quoting them.
 * A fact written down in two places diverges; this file is the one place the rest of the site
 * already treats as the source of truth, so the endpoint is derived from it.
 *
 * THE MEMBERSHIP, THE ORDER AND EVERY WORD ARE HIS, and each has a record. The list and its
 * order are the Building block he sent on 15 Dec 2026 09:53:00 SGT (record dc68f159), which
 * also dropped `granola-to-minutes` and `homebrew-tap`. Each repo's line is the one he picked on
 * 28 Nov (record d07b8c78): that repo's own line from his profile README, cut to one line, so
 * the site and the READMEs say the same; mac-upkeep's is his first-person rewording of 30 Nov
 * (record 9e507e4e). The LLM wiki line is his "Describe, no name" of 28 Nov (record bf1968ec),
 * and the Claude Code line is his pick of 15 Dec 09:59:22 SGT (record 1c7b4113), with no name.
 * No line ends with a period: each is a caption, not a sentence.
 *
 * DO NOT REBUILD IT FROM THE GITHUB REPOS API. Membership is his editorial choice, not a rule
 * over repository metadata: two entries are private repos a visitor cannot open, and public
 * repos he left out are not a gap to "helpfully" close. A line here is a self-description, so
 * a commit date is never evidence that one has expired. Ask; do not audit.
 *
 * A PRIVATE ENTRY HAS NO `repo_url`, because a link to a private repo is a 404 for every reader
 * but him. It may carry a plain `name` as its label (the LLM wiki) or none at all (the Claude
 * Code line), and the label is never the repository's name. The type cannot tell a private repo
 * from a public one — giving an entry a `repo_url` simply makes it public — so what it does hold
 * is the other half: an entry with a link must have a name to label it.
 *
 * MAINTAINED BY HAND, with the cost named. A scheduled job writing a bot-owned JSON was built
 * here once and deleted, because these change a few times a year and a bot cannot curate.
 */
export type Project =
    | {name: string, description: string, repo_url: string}
    | {name?: string, description: string, repo_url?: never}

export const PROJECTS: Project[] = [{
    name: "portfolio-v2",
    description: "My personal site, calvin.sg, with pages that update themselves from Strava overnight",
    repo_url: "https://github.com/calvindotsg/portfolio-v2"
}, {
    name: "LLM wiki",
    description: "My AI agents keep it on the Karpathy LLM-wiki pattern: training first, now much more"
}, {
    description: "My private Claude Code setup: skills, hooks and an orchestrator that runs my coding sessions and asks me only what needs me"
}, {
    name: "mac-upkeep",
    description: "My Mac’s upkeep in one CLI, no config: caches, updates, Brewfile and git sync on boot and weekly via launchd",
    repo_url: "https://github.com/calvindotsg/mac-upkeep"
}]

/**
 * The About card's own voice, one bullet per entry. It is ONE line now, and this note is the
 * record of why the second one left, because that removal is the one thing this file spent a
 * paragraph arguing an agent must not do on its own.
 *
 * THE SECOND LINE ADVERTISED A "1000km in 5 weeks" CHALLENGE, AND ITS AGE WAS NEVER THE
 * ARGUMENT AGAINST IT. A copy audit reached for it because it had not changed in over a year,
 * which measures the git log rather than the challenge, and the challenge was still on at the
 * time — so it was kept, and the defence written here was correct. `plans/README.md` filed the
 * same finding as DIRECT-04 and left it open on the same grounds: it is the owner's own voice,
 * so an agent should not rewrite it. THE OWNER ASKED FOR IT, which is exactly and only what
 * could settle it; that entry now carries the resolution.
 *
 * WHAT SURVIVES IS THE RULE RATHER THAN THE SENTENCE IT PROTECTED. A line here is a
 * self-description, so a commit date is never evidence that one has expired — and neither is a
 * removed line being missed. Ask; do not audit.
 */
export const ABOUT_ME: {
    description: string[]
} = {
    description: [
        "Cycling? Count me in! A long run? Anytime!"
    ]
}

/**
 * Written once, read three times: as the intro card's `<h1>`, as {@link METADATA.full_name} and
 * inside {@link METADATA.title}. It lives here rather than in `site.ts` because `site.ts` already
 * reads this module, so the import can only run this way. The headline is his pick of 28 Nov 2026
 * 09:55:40 SGT, record 9d682b61: "just "Calvin Loh" is good", which retired "Hi, I'm Calvin".
 */
export const FULL_NAME = "Calvin Loh"

/**
 * The intro card's hero stack — the first line is the `<h1>`, his name, and carries the brand mark,
 * the rest are taglines drawn as paragraphs, and THE JOB LINE IS DERIVED like every other
 * statement of the job on this site. The card splits the array, so a line added here is a
 * tagline wherever it sits after the first; see `src/components/IntroCard.astro`.
 *
 * IT USED TO BE A TYPED COPY, AND IT WAS WRONG. The line was character-identical to the NCS title
 * of the day — {@link CAREER}[1].job_name, held until Aug 2023 — while the role card a few hundred
 * pixels below it announced the then-current HeyMax one from {@link CAREER}[0] and showed the NCS
 * one with its own dates. The page stated the previous employer's job title as the present tense,
 * in its own largest type. A review panel found it while the fix for
 * the identical defect in `<title>` was in flight: correcting one typed copy of a fact and leaving
 * the other is not a fix, it is a relocation.
 *
 * "ENTHUSIASTIC LEARNER" IS GONE, and the reason is the one the maintainer gave: it is not a
 * reference worth keeping anywhere. It named nothing else on the site — no card, no page, no goal,
 * no event — and it was already cut from {@link METADATA.title} for the pixels. Cutting it here too
 * is what makes that a decision about the copy rather than a truncation forced by a budget, and it
 * pays for the longer job line: the stack went to three lines from four.
 *
 * THE TAGLINES RUN SPORT FIRST AND THE JOB LAST, and that is an editorial call rather than a
 * derived one — so it is written down here, where the lines are, instead of being inferred from
 * their order. `Runner.` was missing outright while a running goal card, a running patch wall and
 * a running spine all shipped, and the job led a hero standing on a page whose every other card is
 * about the training. The stack is back to four lines: greeting, `Runner.`, `Road cyclist.`, job.
 *
 * IT COSTS ONE LINE AND THE CARD ABSORBS IT AT `md` AND UP — measured on builds of both revisions
 * in one sitting, not assumed, because the figures move with whatever the system font stack
 * resolves to and a pair read on different days is not a comparison. The copy column reserves
 * `md:min-h-[18.75rem]` and centres what it holds, so a fourth line spends slack that column was
 * already carrying: the type block goes 86.95 to 114.95, and the card and `<main>` measure the
 * same on both revisions at 1280, 1440 and 1024. That is the height budget `src/pages/index.astro`
 * keeps, untouched. Below `md` there is no slack to spend, and the document grows by exactly that
 * line — 28px at 390x844.
 *
 * A FIFTH LINE IS NOT FREE, AND WHAT IT COSTS DEPENDS ON WHERE THE SLACK RAN OUT. Read the note in
 * `src/components/IntroCard.astro` before adding one: past the floor the column sizes to its own
 * content, so the line lands on the card and then on `<main>`, whose budget is 14px at 1280 and
 * 24px at 1024. Nothing clips either way — that is the floor's whole job — but the one screen the
 * home page promises is spent.
 *
 * ANY EDIT HERE OWES A `public/preview.jpg` REGENERATION. That file is both the OG/social image and
 * README's hero, and it is a render of this very card. It used to go stale invisibly — nothing
 * builds it, and this note said the recipe was recorded with the file when no such record had ever
 * been written, so the warning pointed at nothing. Both halves are fixed in `tests/content.test.ts`:
 * a fingerprint over the content this card renders reddens when the depiction changes, and the
 * recipe sits beside it. A restyle still slips through — the gate watches the copy, not the drawing.
 */
export const WELCOME: {
    /**
     * THE BRAND MARK'S ACCESSIBLE NAME, and the one placement where the mark's bar has a
     * reader who can be told what it measures. `{percent}` is substituted with the live
     * figure by the card.
     *
     * That substitution is why this string exists at all rather than the mark being
     * `aria-hidden` like every other decoration. `/design`'s Brand Mark section argues that
     * the mark stands outside this system's Data Visualization rules — "say what a bar is
     * measured against; print the number as well" — BECAUSE a favicon has 16 pixels and no
     * room for a caption. That argument only holds if the mark takes the caption wherever
     * there IS room, and here there is: a name is not competing for space with anything.
     *
     * There is no `greeting_icon` any more. It was a stock Remix glyph of a figure with its
     * arms out — a mark that said nothing this site owns. The brand mark replaces it, and the
     * census in `src/lib/icons.ts` fell by one. THE OLD ID IS DELIBERATELY NOT WRITTEN HERE:
     * that the retired glyph's name appears nowhere under `src/` is one of this change's own
     * acceptance criteria, and a comment naming it is exactly what would keep it alive — a
     * grep does not care that the only remaining hit is a note explaining its own absence.
     */
    mark_label: string
    /**
     * THE PORTRAIT'S ALT TEXT, and it describes the photo rather than repeating the name,
     * because the greeting beside it already says who this is. It belongs to the bytes in
     * `src/assets/me.webp`: replace the photo and this line is owed in the same change.
     */
    portrait_alt: string
    description: string[]
} = {
    mark_label: "Calvin's mark — its bar is {percent}% full, the average of this year's "
        + "cycling and running goals",
    portrait_alt: "Calvin smiling and making a peace sign, in a black T-shirt in front of green leaves",
    description: [FULL_NAME, "Runner.", "Road cyclist.", `${CAREER[0].job_name}.`]
}

/**
 * The Now card. `description` is the status line; the three `explainer_*` fields
 * are the link out to what a "/now page" even is.
 *
 * That link used to be the visible words "what's that ?", sitting on a second line
 * directly under a hand-rolled heading — which is what made this the one card whose
 * heading did not reserve the same space beneath it as the other five. The heading
 * was hand-rolled precisely because the link had to share its row. See
 * `src/components/Now.astro`.
 *
 * `explainer_name` is the SUBJECT HALF of the link's accessible name, announced
 * verbatim and FIRST: the icon beside it is aria-hidden and there is no visible text,
 * so a screen reader gets this string followed by {@link NEW_TAB_NOTICE}. Read off the
 * accessibility tree, the whole name is "What's a /now page? (opens in a new tab)".
 * It used to be the whole name, and the sentence saying so outlived the second span. It says what the destination explains rather than gesturing at
 * it — "what's that ?" reads fine beside the word it follows and says nothing at all
 * when read out of a list of links.
 *
 * `heading` IS HERE BECAUSE IT HAS TWO READERS. The card wore it as a literal for as long as
 * the card was its only reader; `/design` now draws the live indicator's specimen as the
 * home page's own arrangement — this word with the dot after it — and a word drawn at two
 * ends is one string, for the reason `NEXT_RACE.control` is.
 */
export const NOW: {
    heading: string
    description: string
    explainer_url: string
    explainer_name: string
    explainer_icon: string
} = {
    heading: "Now",
    description: "Building processes at a startup, probably running when you find me",
    explainer_url: "https://sive.rs/nowff",
    explainer_name: "What's a /now page?",
    explainer_icon: "ri:information-line"
}

/**
 * THE C2 HOME PAGE'S OWN WORDS (design plan section 7 row 5, his pick of layout C2, record
 * 826a80e8). Each string is either his or a label the plan's mock drew, and the two that
 * are his are named: the year heading and the link under it are his pick of 14 December
 * 2026, record 7217bc7c ("{year} so far" and "Every year, week by week"). Labels are set in
 * sentence case, never uppercase-tracked, by his ruling fce443b3; the words stay as drawn.
 *
 * `{year}` is filled from the build's own year, so on 1 January the heading moves with the
 * calendar and nobody edits it.
 */
export const YEAR_SO_FAR: {
    heading: string
    swim_name: string
    swim_none: string
    to_go: string
    met: string
    weeks_heading: string
    link: string
} = {
    heading: "{year} so far",
    swim_name: "Swimming",
    swim_none: "no goal in {year}",
    to_go: "{percent}% · {left} {unit} to go",
    met: "{percent}% · Goal met",
    weeks_heading: "The last 12 weeks",
    link: "Every year, week by week",
}

/**
 * The next race booked in ANY sport and ANY year, which is a different question from a
 * goal's next race (`nextRace` in `src/lib/projection.ts` is one sport inside one goal
 * year). The label reads "Next event · in 97 days" as the mock drew it, in days rather
 * than weeks, because his ruling fce443b3 kept those words.
 */
export const NEXT_EVENT: {
    heading: string
    in_days: string
    tomorrow: string
    today: string
    under_way: string
    none: string
} = {
    heading: "Next event",
    in_days: "in {days} days",
    tomorrow: "tomorrow",
    today: "today",
    under_way: "under way",
    none: "Nothing booked yet",
}

/**
 * The Work and Building block. "Now" heads the current role and wears the live indicator,
 * which is the Now card's job carried into Work, as the plan's section 6.4 merges them.
 */
export const WORK: {
    heading: string
    now_label: string
    before: string
    building_heading: string
} = {
    heading: "Work",
    now_label: "Now · {start} to today",
    before: "Before: {job}, ",
    building_heading: "Building",
}
