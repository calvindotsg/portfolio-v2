/**
 * THE GESTURE OF A CHART THAT IS READ BY SLIDING, for the 52 weeks (`YearScrub.astro`) and an event's splits
 * (`SplitStrip.astro`): which bar a pointer means, where the thumb stands, and what counts as a slide. What a pick does is
 * each chart's own, because one is a set of radios and the other a slider.
 */

const centre = (el: Element): number => {
    const box = el.getBoundingClientRect()
    return box.left + box.width / 2
}

/** The one of `bars` whose middle is nearest to `x`. */
export function nearest(bars: readonly Element[], x: number): number {
    const far = bars.map((bar) => Math.abs(x - centre(bar)))
    return far.indexOf(Math.min(...far))
}

/** Stand the thumb of a rail under a bar. */
export function placeThumb(thumb: HTMLElement, rail: Element, bar: Element): void {
    thumb.style.left = `${centre(bar) - rail.getBoundingClientRect().left}px`
}

type Slide = {
    /** A press, a slide or a tap means this place. */
    pick: (x: number) => void
    /** A press that is not this gesture's to take. */
    skip?: (e: PointerEvent) => boolean
    /** A pointer moves with no slide under way: a mouse that hovers. */
    idle?: (e: PointerEvent) => void
    /** A slide or a tap ended with a pick. */
    picked?: (e: PointerEvent) => void
    /** The browser took the gesture back, to scroll the page. */
    cancelled?: () => void
}

/**
 * Read a press and a slide on any of `parts`, as one target.
 *
 * A MOUSE PICKS WHERE IT IS PRESSED. A TOUCH OR A PEN may be the start of a vertical scroll, which the chart's `pan-y`
 * hands to the browser (it then sends pointercancel). So it picks nothing on landing: a lift where it landed is a tap,
 * and a move mostly sideways is a slide.
 *
 * ONE POINTER OWNS A GESTURE UNTIL IT LIFTS: a second finger cannot take it over. The ids this returns are the pointers
 * shut out that way, for a chart whose bars also answer a click.
 *
 * The slide is the pointer THIS code grabbed. The browser's own capture cannot say so: it captures every touch on
 * landing, so a scroll begun on the rail would read as a slide.
 *
 * A SLIDE KEEPS THE PAGE STILL. `pan-y` alone does not on a phone: WebKit lets a finger that started sideways and
 * drifts down scroll the page (bugs.webkit.org 232545), and cancelling a pointer event stops no scroll (203335). So
 * each `touchmove` of a slide under way is cancelled, by a listener that is not passive. One finger only: two still
 * pinch. A touch that starts downward is never grabbed, so it still scrolls.
 */
export function onSlide(parts: readonly HTMLElement[], {pick, skip, idle, picked, cancelled}: Slide): Set<number> {
    const SLOP = 8
    const shut = new Set<number>()
    let sliding: number | undefined
    let landed: {id: number, x: number, y: number} | undefined
    for (const el of parts) {
        const grab = (e: PointerEvent) => {
            sliding = e.pointerId
            el.setPointerCapture(e.pointerId)
            pick(e.clientX)
        }
        el.addEventListener("touchmove", (e) => {
            if (sliding !== undefined && e.touches.length === 1 && e.cancelable) e.preventDefault()
        }, {passive: false})
        el.addEventListener("pointerdown", (e) => {
            shut.delete(e.pointerId)
            // a right, middle or pen barrel press opens a menu or a link, never a pick
            if (skip?.(e) || e.button !== 0) return
            if (sliding !== undefined || landed) {
                shut.add(e.pointerId)
                return
            }
            if (e.pointerType !== "mouse") {
                landed = {id: e.pointerId, x: e.clientX, y: e.clientY}
                return
            }
            e.preventDefault()
            grab(e)
        })
        el.addEventListener("pointermove", (e) => {
            if (sliding === e.pointerId) {
                // pointerup waits for the LAST button: the primary lifting ends the slide
                if (e.pointerType === "mouse" && (e.buttons & 1) === 0) sliding = undefined
                else pick(e.clientX)
            } else if (landed?.id === e.pointerId) {
                const dx = Math.abs(e.clientX - landed.x)
                const dy = Math.abs(e.clientY - landed.y)
                if (dx > SLOP && dx > dy) {
                    landed = undefined
                    grab(e)
                } else if (dy > SLOP) landed = undefined
            } else idle?.(e)
        })
        // The lift is a pick for a slide as much as for a tap: it can land past the last move.
        el.addEventListener("pointerup", (e) => {
            if (sliding !== e.pointerId && landed?.id !== e.pointerId) return
            sliding = landed = undefined
            picked?.(e)
            pick(e.clientX)
        })
        el.addEventListener("pointercancel", (e) => {
            // a cancelled pointer sends no click, so its id leaves the shut set here
            shut.delete(e.pointerId)
            if (sliding === e.pointerId) sliding = undefined
            if (landed?.id === e.pointerId) landed = undefined
            cancelled?.()
        })
    }
    return shut
}
