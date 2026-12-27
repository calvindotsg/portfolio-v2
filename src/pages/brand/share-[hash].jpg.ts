import type {APIRoute} from "astro"

import {shareBytes, shareHash} from "../../lib/share-picture"

/** `/brand/share-<hash>.jpg` — the share picture. See `src/lib/share-picture.ts` for the name. */
export const getStaticPaths = () => [{params: {hash: shareHash(shareBytes())}}]

export const GET: APIRoute = () =>
    new Response(new Uint8Array(shareBytes()), {headers: {"content-type": "image/jpeg"}})
