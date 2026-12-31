import {createHash} from "node:crypto"
import {readFileSync} from "node:fs"

import {FULL_NAME, WELCOME} from "../content/home"
import {METADATA} from "../content/site"

/**
 * THE PICTURE A SHARED LINK UNFURLS TO, AT AN ADDRESS THAT CHANGES WHEN THE PICTURE DOES. Chat apps
 * and social sites cache a card's image by its URL, so a new picture under the old name goes on
 * showing the old one. The hash is of the file's own bytes, and `src/pages/brand/share-[hash].jpg.ts`
 * serves them. `/preview.jpg` stays where it was, for the cards already shared and for README.md.
 *
 * The path is relative to the working directory for the reason `src/lib/palette.ts` gives.
 */
export const shareBytes = (): Buffer => readFileSync("public/preview.jpg")

export const shareHash = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex").slice(0, 16)

export const SHARE_PICTURE = {
    url: new URL(`/brand/share-${shareHash(shareBytes())}.jpg`, METADATA.site_url).href,
    width: 1200,
    height: 630,
    /** The words drawn on the picture, from where the page keeps them. Their first line is the name. */
    alt: `${FULL_NAME}. ${WELCOME.description.slice(1).join(" ")}`,
}
