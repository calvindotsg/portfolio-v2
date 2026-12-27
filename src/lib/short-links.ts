import {appendFileSync} from "node:fs"
import type {AstroIntegration} from "astro"

import {LINKS} from "../content/site"

/**
 * SHORT LINKS: calvin.sg/strava opens his Strava profile, and so on for every entry of `LINKS`.
 *
 * THEY ARE MADE FROM `LINKS`, so a profile that moves is one edit and every link he has given out still
 * works. That is also why they are 302 and not 301: a browser keeps a 301, and the target may change.
 *
 * The rules join `public/_redirects` once the build is done, because a route cannot make that file:
 * Astro skips a page whose name starts with an underscore. The host tells `/strava` from `/strava/`.
 */
export const shortLinkRules = (): string[] =>
    LINKS.flatMap(({short, link}) => [`/${short}  ${link}  302`, `/${short}/  ${link}  302`])

export const shortLinks = (): AstroIntegration => ({
    name: "short-links",
    hooks: {
        "astro:build:done": ({dir}) => {
            appendFileSync(new URL("_redirects", dir),
                `#\n# Short links, one for each profile in LINKS (src/lib/short-links.ts).\n${shortLinkRules().join("\n")}\n`)
        },
    },
})
