/**
 * THE GESTURE OF A CHART THAT IS READ BY SLIDING, for the 52 weeks (`YearScrub.astro`) and an event's splits
 * (`SplitStrip.astro`): which bar a pointer means, where the thumb stands, what a hover reads and what counts as a slide.
 * What a pick does is each chart's own, because one is a set of radios and the other a slider.
 */

const centre = (el: Element): number => {
    const box = el.getBoundingClientRect()
    return box.left + box.width / 2
}

/** How far a press may stray and still be a tap or a click. */
const SLOP = 8

/** The one of `bars` whose middle is nearest to `x`. */
export function nearest(bars: readonly Element[], x: number): number {
    const far = bars.map((bar) => Math.abs(x - centre(bar)))
    return far.indexOf(Math.min(...far))
}

/** Stand the thumb of a rail under a bar. */
export function placeThumb(thumb: HTMLElement, rail: Element, bar: Element): void {
    thumb.style.left = `${centre(bar) - rail.getBoundingClientRect().left}px`
}

/**
 * WHAT A HOVER READS: the bar nearest in x, anywhere from the top of `top` to the foot of `bottom`, so the space above a
 * short bar, the gaps and the rail all read. It is a preview: `bar` says it, `changed` says to draw again, and neither
 * changes the pick. A mouse and a hovering pen read; a finger does not.
 *
 * THAT AREA IS ONE RULE, `covers`, AND A MOUSE CAN PICK ANYWHERE IN IT. A plain click where `onSlide` takes no press
 * (the space above the bars, the gap above the rail) hands `keep` the bar being shown. A press that moves or selects text
 * there is for the words: it keeps nothing, and its click is cancelled so that no label under it is pressed.
 *
 * THE READING HOLDS STILL while a button is down, and while the pointer is inside text selected in `box`, so words drawn
 * in that space can be dragged over and copied.
 *
 * The place is worked out from the pointer's last position, so a page scrolled under a still mouse stays right. `drop`
 * puts a preview away after a pick, until the pointer moves again.
 */
export function onHover(box: HTMLElement, top: Element, bottom: Element, bars: readonly Element[], changed: () => void,
                        keep: (bar: number) => void) {
    let read: number | undefined
    let last: {x: number, y: number, down: boolean} | undefined
    let press: {x: number, y: number} | undefined

    const covers = (x: number, y: number) => {
        const {left, width, top: from} = top.getBoundingClientRect()
        return x >= left && x <= left + width && y >= from && y <= bottom.getBoundingClientRect().bottom
    }
    /** The text selected in `box`, where there is any. */
    const selection = () => {
        const selected = box.ownerDocument.getSelection?.()
        return selected && !selected.isCollapsed && box.contains(selected.anchorNode) ? selected : undefined
    }
    const inSelection = (x: number, y: number) => Array.from(selection()?.getRangeAt(0).getClientRects() ?? [])
        .some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
    const look = () => {
        if (!last || last.down) return
        const inside = covers(last.x, last.y)
        if (inside && inSelection(last.x, last.y)) return
        read = inside ? nearest(bars, last.x) : undefined
        changed()
    }
    const forget = () => {
        last = read = undefined
        changed()
    }
    const moved = (e: PointerEvent) => {
        if (e.pointerType === "touch") return
        last = {x: e.clientX, y: e.clientY, down: e.buttons !== 0}
        look()
    }
    box.addEventListener("pointermove", moved)
    box.addEventListener("pointerover", moved)
    // the lift reads nothing by itself: a selection just dragged stays in view until the pointer moves
    box.addEventListener("pointerup", () => {
        if (last) last.down = false
    })
    box.addEventListener("pointerdown", (e) => {
        // the main button of a mouse, on a place that reads and that no slide took: `onSlide` cancels the presses it takes
        press = e.pointerType === "mouse" && e.button === 0 && !e.defaultPrevented && covers(e.clientX, e.clientY)
            ? {x: e.clientX, y: e.clientY} : undefined
        if (e.pointerType === "touch") forget()
        else if (last) last.down = true
    })
    box.addEventListener("click", (e) => {
        const from = press
        press = undefined
        if (!from || e.detail === 0) return
        if (selection() || Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLOP) e.preventDefault()
        else keep(read ?? nearest(bars, e.clientX))
    })
    box.addEventListener("pointerleave", (e) => {
        if (e.pointerType === "touch") return
        // dragged out with the button down: the reading goes when the button does
        if (e.buttons !== 0) box.ownerDocument.addEventListener("pointerup", forget, {once: true})
        else forget()
    })
    window.addEventListener("scroll", look, {passive: true})

    return {
        bar: () => read,
        covers,
        drop: () => {
            read = undefined
        },
        /** Put the preview away until the pointer moves again, and draw. */
        clear: forget,
        refresh: look,
    }
}

type Slide = {
    /** A press, a slide or a tap means this place. */
    pick: (x: number) => void
    /** A press that is not this gesture's to take. */
    skip?: (e: PointerEvent) => boolean
    /** A slide or a tap ended with a pick. */
    picked?: (e: PointerEvent) => void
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
export function onSlide(parts: readonly HTMLElement[], {pick, skip, picked}: Slide): Set<number> {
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
                // cancelled like a press the slide takes, so that `onHover` keeps nothing for it
                e.preventDefault()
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
            }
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
        })
    }
    return shut
}
