/**
 * THE THEME A PAGE SHOWS: what the reader pressed in this tab, else what their system asks for, so a new visit
 * follows the system. The script in `BasicLayout.astro`'s head says the same before first paint; it is inline
 * and cannot import this.
 */
export const themeFor = (pressed: string | null, systemDark: boolean): "light" | "dark" =>
    pressed === "light" || pressed === "dark" ? pressed : systemDark ? "dark" : "light"

/**
 * ONE FADE FOR A SWITCH BETWEEN LIGHT AND DARK. A theme is a set of custom properties, so every element that
 * eases its colours would ease them on its own curve: the buttons lagged the page and flashed. So while the
 * theme changes, `data-switching` turns every element's own transition off (`BasicLayout.astro`), and the
 * browser cross-fades the page as one picture where it can (a view transition). Where it cannot, or where the
 * reader asks for less motion, everything changes at once.
 */
export function switchTheme(doc: Document, apply: () => void): void {
    const root = doc.documentElement
    const reduced = doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    const change = () => {
        root.setAttribute("data-switching", "")
        apply()
        // styles are worked out again while the transitions are still off, so none starts when they come back
        void root.offsetWidth
    }
    const done = () => root.removeAttribute("data-switching")
    if (reduced || !("startViewTransition" in doc)) {
        change()
        done()
        return
    }
    const fade = doc.startViewTransition(change)
    // a second press skips the first fade, which rejects `ready`: nothing to report
    fade.ready.catch(() => {})
    void fade.finished.finally(done)
}
