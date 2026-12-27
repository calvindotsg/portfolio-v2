import {experimental_AstroContainer as AstroContainer} from "astro/container";
import {parseHTML} from "linkedom";
import {describe, expect, it, vi} from "vitest";

import NextEvent from "../src/components/NextEvent.astro";
import TrainingYear from "../src/components/TrainingYear.astro";
import {GOAL_YEAR} from "../src/data/goals";
import type {RaceEvent} from "../src/lib/race";

/**
 * WHAT THIS SUITE IS FOR: the two cards that name the next event, drawn from a tour whose first leg is
 * cancelled, in another country and another sport than the leg that is still on.
 *
 * No race on record is like that, so the built pages cannot show it. The address is the first leg's,
 * because the tour's one box has that id; every word is the second's. The races are replaced here
 * rather than passed in, because both components read them for themselves.
 */
vi.mock("../src/data/races", () => {
    const leg = (date: string, name: string, over: Partial<RaceEvent>) =>
        ({date, name, tour: "Tour", advertised_km: 100, ...over}) as RaceEvent;
    return {EVENTS: [
        leg("2999-06-10", "Tour - one", {sport: "running", country: "Thailand", outcome: "cancelled"}),
        leg("2999-06-12", "Tour - two", {sport: "cycling", country: "Malaysia"}),
    ]};
});

describe("a card for a tour whose first leg is cancelled", () => {
    it.each([["home", NextEvent, {}, ".ev"], ["training", TrainingYear, {year: GOAL_YEAR}, ".up-next"]] as const)(
        "names the leg still on, and opens the tour's box: %s", async (page, component, props, card) => {
            const {document} = parseHTML(`<html><body>${await (await AstroContainer.create()).renderToString(component, {props})}</body></html>`);
            const drawn = document.querySelector(card)!;
            expect(drawn.getAttribute("href")).toBe("/training/2999/#2999-06-10-tour-one");
            expect(drawn.querySelector("[data-sport]")?.getAttribute("data-sport")).toBe("cycling");
            expect(drawn.textContent).not.toContain("Thailand");
            if (page === "home") expect(drawn.textContent).toContain("Malaysia");
        });
});
