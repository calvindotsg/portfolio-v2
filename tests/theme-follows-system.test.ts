import {readFileSync} from "node:fs";
import {parseHTML} from "linkedom";
import {describe, expect, it} from "vitest";

/**
 * WHAT THIS SUITE IS FOR: every new visit opens in the theme of the reader's system. A press of the theme
 * button holds while its tab stays open and no longer. It runs the two scripts the built home page ships,
 * the one in `<head>` and the button's, against a stand-in browser. The button reports the theme through
 * `aria-pressed`, which only its script can keep true, so that is run here too and not searched for.
 */
const html = readFileSync("dist/index.html", "utf8");
const scripts = (tag: RegExp) => [...html.matchAll(tag)].map((m) => m[1]);
// the first runs as it is met, before paint; the button's is a module, which runs once the button exists
const head = scripts(/<script>([\s\S]*?)<\/script>/g).filter((s) => s.includes("prefers-color-scheme"));
const button = scripts(/<script type="module">([\s\S]*?)<\/script>/g).filter((s) => s.includes("aria-pressed"));

type Store = Map<string, string>;

const storage = (store: Store) => ({
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
});

/** Storage as a browser that blocks it behaves: every call throws. */
const blocked = () => {
    const refuse = () => {
        throw new Error("SecurityError");
    };
    return {getItem: refuse, setItem: refuse, removeItem: refuse};
};

/** One load of the page. `tab` lasts as long as the tab, `browser` across visits. */
function visit({dark = false, tab = new Map() as Store, browser = new Map() as Store, refuses = false} = {}) {
    const {document} = parseHTML(`<html data-theme="light"><body>
        <button id="theme-toggle" type="button" aria-pressed="false"></button></body></html>`);
    let onSystem = () => {};
    const system = {matches: dark, addEventListener: (_: string, f: () => void) => onSystem = f};
    const listened: string[] = [];
    const window = {matchMedia: () => system, addEventListener: (type: string) => void listened.push(type)};
    const local = refuses ? blocked() : storage(browser);
    const session = refuses ? blocked() : storage(tab);
    for (const src of [...head, ...button]) {
        new Function("document", "localStorage", "sessionStorage", "window", src)(document, local, session, window);
    }
    const toggle = document.getElementById("theme-toggle")!;
    return {
        listened,
        theme: () => document.documentElement.getAttribute("data-theme"),
        pressed: () => toggle.getAttribute("aria-pressed"),
        press: () => toggle.dispatchEvent(new document.defaultView!.Event("click")),
        systemTurns: (to: "light" | "dark") => {
            system.matches = to === "dark";
            onSystem();
        },
    };
}

describe("the theme of a visit", () => {
    it("finds both scripts in the built page", () => {
        expect([head.length, button.length]).toEqual([1, 1]);
    });

    // both directions: a script that writes a constant passes one of them
    it.each([[false, ["light", "false"], ["dark", "true"]], [true, ["dark", "true"], ["light", "false"]]])(
        "reports the theme it is in, before and after a press (system dark: %s)", (dark, before, after) => {
            const page = visit({dark});
            expect([page.theme(), page.pressed()]).toEqual(before);
            page.press();
            expect([page.theme(), page.pressed()]).toEqual(after);
        });

    it("forgets a press once the tab is closed", () => {
        const browser: Store = new Map();
        const first = visit({browser});
        first.press();
        expect(first.theme()).toBe("dark");
        expect(visit({browser}).theme()).toBe("light");
    });

    it("ignores a choice an earlier version kept for good, and removes it", () => {
        const browser: Store = new Map([["theme", "light"]]);
        expect(visit({dark: true, browser}).theme()).toBe("dark");
        expect(browser.has("theme")).toBe(false);
    });

    it("follows a change of the system's at once while this tab has no press, whatever was kept before", () => {
        const page = visit({browser: new Map([["theme", "light"]])});
        page.systemTurns("dark");
        expect(page.theme()).toBe("dark");
        page.systemTurns("light");
        expect(page.theme()).toBe("light");
    });

    it("holds a press for the rest of the tab, on this page and the next", () => {
        const tab: Store = new Map();
        const page = visit({tab});
        page.press();
        page.systemTurns("light");
        expect(page.theme()).toBe("dark");
        expect(visit({tab}).theme()).toBe("dark");
    });

    it("lands on the system's theme where storage is blocked, and the button still works", () => {
        const page = visit({dark: true, refuses: true});
        expect(page.theme()).toBe("dark");
        page.press();
        page.systemTurns("dark");
        expect(page.theme()).toBe("light");
    });

    it("does not listen for another tab", () => {
        expect(visit().listened).not.toContain("storage");
    });
});
