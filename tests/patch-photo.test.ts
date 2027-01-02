import {readdirSync, readFileSync} from "node:fs";
import sharp from "sharp";
import {parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

import {PATCHES} from "../src/content/races";
import {TRAINING} from "../src/content/training";
import {PATCH_LOOKS} from "../src/data/patch-looks";
import {latestFinishes} from "../src/lib/finishes";
import {pageCss} from "./helpers/css";

/**
 * WHAT THIS SUITE IS FOR: a photo on a finisher patch gives away nothing but the picture.
 *
 * A photo straight from a phone carries where and when it was taken, and this repository is public, so
 * the file itself is held here and not only the page. The same goes for every size the build cuts from it.
 * It also holds the shape every width crops from, and the words a reader gets who cannot see it.
 */

const FOLDER = "src/assets/patches";
const source = readFileSync("src/components/EventPatch.astro", "utf8");
const files = readdirSync(FOLDER).filter((name) => !name.startsWith("."));
const photos = Object.entries(PATCH_LOOKS).flatMap(([id, look]) => look.photo ? [{id, photo: look.photo}] : []);
/** Every file a patch draws, the second photo inside it too. */
const drawn = Object.entries(PATCH_LOOKS).flatMap(([id, {photo, close}]) => [photo, photo?.wide && {src: photo.wide.src, alt: photo.alt}, close].filter((one) => one !== undefined).map(({src, alt}) => ({id, src, alt})));
/** The small cut of the second photo, in the row that opens: a drawing beside the row's words, so it has none of its own. */
const stubs = Object.entries(PATCH_LOOKS).flatMap(([id, {close}]) => close ? [{id, stub: close.stub}] : []);
const seconds = Object.entries(PATCH_LOOKS).filter(([, look]) => look.close);
/** Every race that has a look of its own and a card on its year's built page. */
const pages = new Map<string, Document>();
const pageOf = (id: string) => {
    const year = id.slice(0, 4);
    if (!pages.has(year)) pages.set(year, parseHTML(readFileSync(`dist/training/${year}/index.html`, "utf8")).document);
    return pages.get(year)!;
};
const cardOf = (id: string) => pageOf(id).getElementById(id)!;
const cards = () => Object.entries(PATCH_LOOKS).map(([id, look]) => ({id, look})).filter(({id}) => pageOf(id).getElementById(id)?.matches(".patch, .dnf"));
const wides = photos.flatMap(({id, photo}) => photo.wide ? [{id, wide: photo.wide}] : []);

/** Every kind of note a picture can carry. A colour profile is not one: it says how to draw it. */
const notes = async (path: string) => {
    const {exif, xmp, iptc, tifftagPhotoshop, comments} = await sharp(path).metadata();
    return Object.entries({exif, xmp, iptc, tifftagPhotoshop, comments}).filter(([, value]) => value?.length).map(([kind]) => kind);
};

/** The home page's two cuts of a race's first photo, which have no words of their own: the card says the race. */
const homes = Object.entries(PATCH_LOOKS).flatMap(([id, {home}]) => home ? [{id, home}] : []);

describe("the cuts on the home page's cards", () => {
    const {document} = parseHTML(readFileSync("dist/index.html", "utf8"));
    const cards = latestFinishes(/<meta name="build-date" content="([^"]+)"/.exec(readFileSync("dist/index.html", "utf8"))![1]).map(({href}) => href.split("#")[1]);
    const folder = readdirSync("src/assets/home").filter((name) => !name.startsWith("."));

    it("are two for every finish with a photo, and no file is over", () => {
        expect(cards.length).toBeGreaterThan(0);
        const led = cards.filter((id) => PATCH_LOOKS[id]?.photo);
        expect(homes.map(({id}) => id).sort()).toEqual(led.sort());
        expect(folder.sort()).toEqual(homes.flatMap(({id}) => [`${id.slice(0, 10)}-group.webp`, `${id.slice(0, 10)}-side.webp`]).sort());
    });

    it.each(homes)("$id has an upright one and a wide one, each in its own place and of its own race", async ({id, home}) => {
        expect(home.side.width / home.side.height, "a strip beside the words").toBeLessThan(0.66);
        expect(Math.abs(home.group.width / home.group.height - 1.42), "from 4:3 to 3:2").toBeLessThan(0.1);
        const card = document.querySelector(`[data-deck="latest-finish"] a[href$="#${id}"]`)!;
        for (const cut of ["side", "group"] as const) {
            const shown = card.querySelectorAll(`.shot.${cut} img`);
            expect(shown, `${id} ${cut}`).toHaveLength(1);
            expect(shown[0].getAttribute("alt"), "the card's words name the race already").toBe("");
            expect(shown[0].getAttribute("loading"), "the one that is not drawn is not fetched").toBe("lazy");
            expect(shown[0].getAttribute("src")).toContain(`${id.slice(0, 10)}-${cut}.`);
            for (const part of shown[0].getAttribute("srcset")!.split(",")) expect(await notes(`dist${part.trim().split(" ")[0]}`)).toEqual([]);
        }
        expect(card.querySelector(".side")!.getAttribute("style")).toBe(`--at:${home.at}%`);
    });

    it.each(folder)("%s carries no place, time or camera", async (name) => {
        expect(await notes(`src/assets/home/${name}`)).toEqual([]);
    });
});

describe("the photos on the patches", () => {
    it("are all in use, named by their race's day", () => {
        expect(files.length).toBeGreaterThan(0);
        const used = [...drawn, ...stubs];
        expect(files).toHaveLength(used.length);
        for (const {id} of used) expect(files.filter((name) => name.startsWith(id.slice(0, 10))), id).toHaveLength(used.filter((one) => one.id === id).length);
    });

    it.each(files)("%s carries no place, time or camera", async (name) => {
        expect(await notes(`${FOLDER}/${name}`)).toEqual([]);
    });

    it.each(photos)("$id has a shape a card can hold, and is sharp or says that its original is not", ({photo}) => {
        const {width, height} = photo.src;
        if (photo.at === undefined) expect(Math.abs(width / height - 1.25), "from upright to a wide group").toBeLessThan(0.55);
        else expect(width / height, "the shape a computer cuts to 3:2").toBeCloseTo(4 / 3, 2);
        expect(width < 1440, "sharp on its screen").toBe(photo.small === true);
    });

    it.each(photos)("$id is drawn on its patch with its words, and every screen keeps its subject", async ({id, photo}) => {
        const {document} = parseHTML(readFileSync(`dist/training/${id.slice(0, 4)}/index.html`, "utf8"));
        const shown = document.getElementById(id)?.querySelector(".photo img");
        expect(shown?.getAttribute("alt")).toBe(photo.alt);
        expect(photo.alt.length).toBeGreaterThan(20);
        expect(photo.alt, "says what it shows, not that it is a picture").not.toMatch(/\b(photo|picture|image)\b/i);
        // the browser's own check reads these off the page, so a photo with no box would never be looked at
        expect(shown?.getAttribute("data-whole")).toBe(photo.whole.join(" "));
        const [x, y, w, h] = photo.whole;
        expect(Math.min(x, y, 1 - x - w, 1 - y - h), "the box lies in the file").toBeGreaterThanOrEqual(0);
        expect(w * h, "a box round a person, not a dot").toBeGreaterThan(0.1);
        if (photo.at === undefined) expect(document.getElementById(id)?.getAttribute("style")).toBe(`--own:${(photo.src.width / photo.src.height).toFixed(4)}`);
        else {
            // a computer draws the file 3:2, so it keeps eight ninths of the height, from where `at` puts them
            const top = photo.at / 100 / 9;
            expect(shown?.closest(".photo")?.getAttribute("style")).toBe(`--at:${photo.at}%`);
            expect(y, "a computer keeps the top of the subject").toBeGreaterThanOrEqual(top - 0.001);
            expect(y + h, "a computer keeps the foot of the subject").toBeLessThanOrEqual(top + 8 / 9 + 0.001);
        }
    });

    it.each(drawn)("$id has every file on its page in words, and no built size carries a note", async ({id, alt}) => {
        const {document} = parseHTML(readFileSync(`dist/training/${id.slice(0, 4)}/index.html`, "utf8"));
        const img = [...document.getElementById(id)!.querySelectorAll("img")].filter((one) => one.getAttribute("alt") === alt);
        expect(img.length, alt).toBeGreaterThan(0);
        for (const part of img.flatMap((one) => one.getAttribute("srcset")!.split(","))) expect(await notes(`dist${part.trim().split(" ")[0]}`)).toEqual([]);
    });

    it("have a small cut of the second one in the closed row, 4:3, with no words of its own and no note", async () => {
        for (const {id, stub} of stubs) {
            expect(stub.width / stub.height, id).toBeCloseTo(4 / 3, 2);
            const {document} = parseHTML(readFileSync(`dist/training/${id.slice(0, 4)}/index.html`, "utf8"));
            const img = document.querySelector(`[id="${id}"] > .more > summary > .stub[aria-hidden="true"] img`);
            expect(img?.getAttribute("alt"), id).toBe("");
            expect(await notes(`dist${img!.getAttribute("src")}`), id).toEqual([]);
        }
    });

    it("have a wide cut only at 2:1, with its own box, and never on an attempt", () => {
        for (const {id, wide} of wides) {
            expect(wide.src.width / wide.src.height, id).toBeCloseTo(2, 1);
            expect(wide.src.width < 1824, `${id} is sharp, or says that its original is not`).toBe(wide.small === true);
            const {document} = parseHTML(readFileSync(`dist/training/${id.slice(0, 4)}/index.html`, "utf8"));
            expect(document.querySelector(`[id="${id}"].patch .wide img`)?.getAttribute("data-whole"), id).toBe(wide.whole.join(" "));
        }
    });

    it("have at most one more behind the row, which names it first and shows a small cut of it while closed", () => {
        expect(seconds.length).toBeGreaterThan(0);
        for (const {id, look} of cards()) {
            const card = cardOf(id);
            const inside = card.querySelectorAll(".more > .full .close-at img");
            expect(card.querySelectorAll(".close-at"), id).toHaveLength(look.close ? 1 : 0);
            expect(inside, `${id}: it stands behind the row`).toHaveLength(look.close ? 1 : 0);
            expect(card.querySelectorAll(".more > summary .stub"), id).toHaveLength(look.close ? 1 : 0);
            const row = card.querySelector(".more > summary > .to-open")?.textContent ?? "";
            expect(row.startsWith(TRAINING.more_open.replace("{parts}", TRAINING.more_close)), `${id}: "${row}"`).toBe(look.close !== undefined);
            expect(card.querySelector("figcaption"), "no line stands under a second photo: its alt text says what it shows").toBeNull();
        }
        expect(TRAINING.more_close, "a candid photo is not a close-up").toBe("another photo");
        expect(pageCss("dist/training/index.html").replace(/\[data-astro[^\]]*\]/g, ""), "the cut goes when the card is open").toContain(".more[open]>summary>:is(.stub,.to-open)");
    });

    it("have the day list beside them only when it is short and the race was finished, and every part in the order it is read", () => {
        const besides = new Set<boolean>();
        for (const {id} of cards()) {
            const full = cardOf(id).querySelector(".more > .full");
            if (!full) continue;
            const days = full.querySelectorAll(".parts-at li").length;
            const wanted = full.querySelector(".close-at") !== null && days > 0 && days <= 6 && cardOf(id).classList.contains("patch");
            expect(full.classList.contains("beside"), id).toBe(wanted);
            besides.add(wanted);
            const order = ["facts", "close-at", "strip-at", "parts-at", "shut"];
            const at = [...full.children].map((part) => order.findIndex((name) => part.classList.contains(name)));
            expect(at, `${id}: a part with no place in the order`).not.toContain(-1);
            expect(at, id).toEqual([...at].sort((x, y) => x - y));
        }
        expect(besides.size, "one card of each kind, or this looked at nothing").toBe(2);
    });

    it("stand first on an attempt too, and its words follow in the order a patch has them", () => {
        const attempts = photos.map(({id}) => cardOf(id)).filter((card) => card.classList.contains("dnf"));
        expect(attempts.length).toBeGreaterThan(0);
        for (const card of attempts) {
            expect([...card.children].map((part) => part.getAttribute("class")!.split(" ")[0]), card.id).toEqual(["photo", "unearned-name", "went", "patch-date", "country", "more"]);
            const [state, date] = card.querySelectorAll(".patch-date > span");
            expect(state.querySelector(".word")?.textContent).toBe(PATCHES.dnf_line);
            expect(date.textContent).toMatch(/\d{4}$/);
        }
    });

    // the words are white, and the lightest thing that can stand behind them is white too
    it("shade the foot of a wide photo so that white words read on a white pixel", () => {
        const stops = [...source.matchAll(/--shade: linear-gradient\(transparent, .*?rgb\(10 10 10 \/ ([\d.]+)\) 4\.5rem, rgb\(10 10 10 \/ ([\d.]+)\)\)/g)];
        expect(stops).toHaveLength(1);
        expect(source, "the name starts where the shade is that deep").toMatch(/\.head::before \{\s*position: absolute;\s*inset: -4\.5rem 0 0;/);
        for (const share of stops[0].slice(1).map(Number)) {
            const c = (255 * (1 - share) + 10 * share) / 255;
            const light = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            expect(1.05 / (light + 0.05)).toBeGreaterThanOrEqual(4.5);
        }
    });

    // measured in Chromium's own print to PDF: a box out of the flow was drawn on the first sheet, over the page's heading
    it("stand in the flow of their patch, so paper draws each on its own", () => {
        const rules = [...pageCss("dist/training/index.html").matchAll(/\.photographed(?:\[[^\]]*\])?\s*>\s*\.photo(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)].map((rule) => rule[1]);
        expect(rules.length).toBeGreaterThan(0);
        for (const rule of rules) expect(rule).not.toMatch(/position:\s*(absolute|fixed)/);
    });
});
