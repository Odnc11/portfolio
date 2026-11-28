/**
 * Mutable state shared between DOM code and the R3F render loop.
 * A plain object (not React state) so pointer, scroll and hover updates
 * never trigger re-renders; useFrame reads it every frame.
 */
export type FocusKind = 'card' | 'wave'

/** A screen rectangle in NDC (x right, y up, both -1..1). */
export interface NdcRect {
  left: number
  right: number
  top: number
  bottom: number
}

export const sceneState = {
  /** Pointer position in NDC [-1, 1], +y up. */
  pointerX: 0,
  pointerY: 0,
  /** The same pointer in client px, for hit tests against DOM rects. */
  clientX: -1,
  clientY: -1,
  /**
   * False once the pointer has left the window, the window lost focus or the tab was
   * hidden: the last position is stale then and must not keep a hover alive.
   */
  pointerInside: false,
  /** Increments each time the page comes back (tab visible / window focused). */
  resumeSeq: 0,
  /** 0 while the hero fills the viewport, 1 once it has scrolled out. Driven by GSAP ScrollTrigger. */
  heroProgress: 0,
  /** Raw window.scrollY; the avatar derives scroll speed from it. */
  scrollY: 0,
  /**
   * What the user is hovering. 'card' makes the avatar walk beside it and look at it;
   * 'wave' (the contact block) makes it wave. `seq` increments on every new hover so
   * the avatar can tell "a different card" from "the same card again".
   */
  focus: {
    active: false,
    kind: 'card' as FocusKind,
    seq: 0,
    /** Visible part of the hovered element */
    rect: { left: 0, right: 0, top: 0, bottom: 0 } as NdcRect,
    /** Right edge of the grid the element sits in: the free space starts there */
    gridRight: 0,
    /** The hovered element itself, so the avatar can re-measure it as it moves */
    el: null as Element | null,
    /** Kept active after the pointer left the card, because `hold` still claims it */
    held: false,
  },
  /**
   * Set while the avatar stands in a gap it opened between cards: returns true while
   * the pointer is still on the presented card or in that gap (see cardRoom.ts).
   */
  hold: null as ((clientX: number, clientY: number) => boolean) | null,
}

let avatarLayer: HTMLElement | null = null
let avatarFront = false

/** Stage registers the element that holds the 3D canvas. */
export function setAvatarLayer(el: HTMLElement | null) {
  avatarLayer = el
  if (el) el.dataset.front = String(avatarFront)
}

/** Render the avatar above the page content (true) or behind it (false). */
export function setAvatarFront(front: boolean) {
  if (front === avatarFront) return
  avatarFront = front
  if (avatarLayer) avatarLayer.dataset.front = String(front)
}

/** Drop a held focus once the pointer has really left the card and its gap. */
function checkHold() {
  const focus = sceneState.focus
  if (focus.held && !sceneState.hold?.(sceneState.clientX, sceneState.clientY)) {
    focus.held = false
    focus.active = false
  }
}

export function trackPointer(): () => void {
  const onMove = (e: PointerEvent) => {
    sceneState.pointerX = (e.clientX / window.innerWidth) * 2 - 1
    sceneState.pointerY = -((e.clientY / window.innerHeight) * 2 - 1)
    sceneState.clientX = e.clientX
    sceneState.clientY = e.clientY
    sceneState.pointerInside = true
    checkHold()
  }
  const onScroll = () => {
    sceneState.scrollY = window.scrollY
    checkHold()
  }
  /*
   * Leaving the page (another tab, another app, the pointer out of the window) fires
   * no pointerleave on the hovered card or avatar. Without this, the avatar keeps the
   * last hover forever: frozen mid-point beside a card, or waving at nobody.
   */
  const release = () => {
    sceneState.pointerInside = false
    sceneState.focus.active = false
    sceneState.focus.held = false
  }
  const onVisibility = () => {
    if (document.hidden) release()
    else sceneState.resumeSeq++
  }
  const onFocus = () => sceneState.resumeSeq++
  const onLeave = (e: MouseEvent) => {
    if (!e.relatedTarget) release()
  }
  onScroll()
  window.addEventListener('pointermove', onMove, { passive: true })
  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('blur', release)
  window.addEventListener('focus', onFocus)
  document.documentElement.addEventListener('mouseleave', onLeave)
  return () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('scroll', onScroll)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('blur', release)
    window.removeEventListener('focus', onFocus)
    document.documentElement.removeEventListener('mouseleave', onLeave)
  }
}

const toNdcX = (px: number) => (px / window.innerWidth) * 2 - 1
const toNdcY = (px: number) => -((px / window.innerHeight) * 2 - 1)

/** Measure an element's visible rect, and its grid's right edge, in NDC. */
export function measureElement(el: Element, out: NdcRect): number {
  const rect = el.getBoundingClientRect()
  out.left = toNdcX(rect.left)
  out.right = toNdcX(rect.right)
  out.top = toNdcY(Math.max(rect.top, 0))
  out.bottom = toNdcY(Math.min(rect.bottom, window.innerHeight))
  const grid = el.parentElement?.getBoundingClientRect()
  return toNdcX(Math.max(rect.right, grid?.right ?? rect.right))
}

/** Tell the avatar what is hovered. */
export function focusElement(el: Element, kind: FocusKind = 'card') {
  const focus = sceneState.focus
  focus.gridRight = measureElement(el, focus.rect)
  focus.kind = kind
  focus.el = el
  focus.seq++
  focus.active = true
  focus.held = false
}

/**
 * Re-establish a hover the page dropped while it was in the background: the pointer
 * may come back already inside the element, where no pointerenter fires.
 */
export function keepFocus(el: Element, kind: FocusKind = 'card') {
  const focus = sceneState.focus
  if (!focus.active || focus.el !== el) focusElement(el, kind)
}

/** Hover ended. Pass the pointer position so a card held by the avatar's gap stays focused. */
export function clearFocus(clientX?: number, clientY?: number) {
  const focus = sceneState.focus
  if (clientX !== undefined && clientY !== undefined && focus.kind === 'card') {
    sceneState.clientX = clientX
    sceneState.clientY = clientY
    if (sceneState.hold?.(clientX, clientY)) {
      focus.held = true
      return
    }
  }
  focus.active = false
  focus.held = false
}

/** Called when the avatar leaves its gap: whatever the gap was holding is released. */
export function releaseHold() {
  sceneState.hold = null
  checkHold()
}

/** Top of the area not covered by the fixed navigation bar, in px. */
const NAV_HEIGHT = 80
/** A card needs this much visible height to be worth walking to. */
const MIN_VISIBLE_PX = 120

/** The spotlight card whose visible centre is closest to the middle of the viewport. */
export function nearestCard(): Element | null {
  let best: Element | null = null
  let bestDistance = Infinity
  for (const el of Array.from(document.querySelectorAll('.spotlight-card'))) {
    const r = el.getBoundingClientRect()
    // A sliver peeking out under the nav bar isn't a card on screen
    const top = Math.max(r.top, NAV_HEIGHT)
    const bottom = Math.min(r.bottom, window.innerHeight)
    if (bottom - top < MIN_VISIBLE_PX) continue
    const d = Math.abs((top + bottom) / 2 - window.innerHeight / 2)
    if (d < bestDistance) {
      bestDistance = d
      best = el
    }
  }
  return best
}
