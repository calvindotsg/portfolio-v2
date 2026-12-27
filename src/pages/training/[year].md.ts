import type {APIRoute} from "astro"
import {TRAINING_YEARS} from "../../lib/training-year"
import {renderTrainingYear} from "../../lib/training-doc"

/** Each year's page as markdown, at the page's own address with `.md`. `/training.md` is this year. */
export function getStaticPaths() {
    return TRAINING_YEARS.map((year) => ({params: {year: String(year)}, props: {year}}))
}

export const GET: APIRoute = ({props}) =>
    new Response(renderTrainingYear((props as {year: number}).year),
        {headers: {"content-type": "text/markdown; charset=utf-8"}})
