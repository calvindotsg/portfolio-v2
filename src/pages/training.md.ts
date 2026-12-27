import type {APIRoute} from "astro"
import {renderTrainingYear} from "../lib/training-doc"

/**
 * This year's training as markdown. It is a file of its own because a route parameter matches zero
 * segments only where it is a whole path segment, so nothing under `training/` can answer `/training.md`.
 */
export const GET: APIRoute = () =>
    new Response(renderTrainingYear(), {headers: {"content-type": "text/markdown; charset=utf-8"}})
