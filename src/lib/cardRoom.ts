/**
 * Making room for the avatar inside a card grid.
 *
 * The 3D stage sits behind the page, so the avatar can only be seen where no card
 * covers it. To stand *between* two cards, the cards right of the gap slide right
 * (into the lane that `.lane-pad` keeps empty) via the CSS `translate` property,
 * which composes with the hover `transform` and never triggers layout.
 *
 * Gap choice for a hovered card in a row of cards:
 *   it has a right neighbour → gap after it; the neighbours slide, the card stays put
 *   it is the last of a row  → gap before it; it slides right itself
 *   it is alone in its row   → no gap (null): the avatar uses the lane beside the grid
 *
 * In a lower row the avatar is taller than the row, so the cards of the row above
 * that sit over the gap are lifted out of the way of its head.
 */
import type { NdcRect } from './sceneState'

export interface Slot {
  /** Card on the left of the gap */
  left: HTMLElement
  /** Card on the right of the gap */
  right: HTMLElement
  /** Cards that slide to open the gap: `right` and everything after it in the row */
  shifted: HTMLElement[]
  /** Cards of the row above that overlap the gap (lifted when the avatar is taller than the row) */
  above: HTMLElement[]
}

export interface Room {
  slot: Slot
  /** How far `shifted` slides right */
  px: number
  /** How far `above` lifts up */
  lift: number
}

const ROOM_X = '--room-x'
const ROOM_Y = '--room-y'

/** Find the gap the avatar should stand in to present `el`, or null if its row has one card. */
export function planSlot(el: Element): Slot | null {
  const card = el as HTMLElement
  const grid = card.parentElement
  if (!grid) return null
  // offsetTop/Left ignore transforms, so a hover lift or an open room can't skew the row
  const row = Array.from(grid.children)
    .filter(
      (c): c is HTMLElement =>
        c instanceof HTMLElement && c.classList.contains('spotlight-card') && Math.abs(c.offsetTop - card.offsetTop) < 4
    )
    .sort((a, b) => a.offsetLeft - b.offsetLeft)
  if (row.length < 2) return null
  const i = row.indexOf(card)
  const k = i < row.length - 1 ? i : i - 1
  const left = row[k]
  const right = row[k + 1]

  // The row directly above, limited to the cards whose span covers the gap
  const cards = Array.from(grid.children).filter(
    (c): c is HTMLElement => c instanceof HTMLElement && c.classList.contains('spotlight-card')
  )
  const prevTop = Math.max(-Infinity, ...cards.map((c) => c.offsetTop).filter((top) => top < card.offsetTop - 4))
  const gapLeft = left.offsetLeft + left.offsetWidth
  const gapRight = right.offsetLeft
  const above = cards.filter(
    (c) =>
      Math.abs(c.offsetTop - prevTop) < 4 &&
      c.offsetLeft < gapRight + 1 &&
      c.offsetLeft + c.offsetWidth > gapLeft - 1
  )
  return { left, right, shifted: row.slice(k + 1), above }
}

/** The grid's column gap in px: the room only needs to add what is missing. */
export function gridGap(slot: Slot): number {
  const grid = slot.left.parentElement
  return grid ? parseFloat(getComputedStyle(grid).columnGap) || 0 : 0
}

// Rooms that are open or still closing. An element shared by two rooms (moving from one
// gap to the next in a three-card row) takes the larger offset.
const open = new Set<Room>()
const touched = new Set<HTMLElement>()

function apply() {
  const xs = new Map<HTMLElement, number>()
  const ys = new Map<HTMLElement, number>()
  for (const room of Array.from(open)) {
    for (const el of room.slot.shifted) xs.set(el, Math.max(xs.get(el) ?? 0, room.px))
    if (room.lift > 0) for (const el of room.slot.above) ys.set(el, Math.max(ys.get(el) ?? 0, room.lift))
  }
  for (const el of Array.from(touched)) {
    if (!xs.has(el)) el.style.removeProperty(ROOM_X)
    if (!ys.has(el)) el.style.removeProperty(ROOM_Y)
    if (!xs.has(el) && !ys.has(el)) touched.delete(el)
  }
  for (const [el, px] of Array.from(xs)) {
    el.style.setProperty(ROOM_X, `${px}px`)
    touched.add(el)
  }
  for (const [el, px] of Array.from(ys)) {
    el.style.setProperty(ROOM_Y, `${-px}px`)
    touched.add(el)
  }
}

export function openRoom(slot: Slot, px: number, lift = 0): Room {
  const room = { slot, px, lift }
  open.add(room)
  apply()
  return room
}

export function closeRoom(room: Room | null) {
  if (room && open.delete(room)) apply()
}

export function closeAllRooms() {
  open.clear()
  apply()
}

/** The gap's live client rect: between the left card's right edge and the right card's left edge. */
function slotClientRect(slot: Slot) {
  const l = slot.left.getBoundingClientRect()
  const r = slot.right.getBoundingClientRect()
  return { left: l.right, right: r.left, top: l.top, bottom: l.bottom, height: l.height }
}

/** The gap in NDC, vertically clipped to the viewport. Returns the row height in px. */
export function measureSlot(slot: Slot, out: NdcRect): number {
  const s = slotClientRect(slot)
  out.left = (s.left / window.innerWidth) * 2 - 1
  out.right = (s.right / window.innerWidth) * 2 - 1
  out.top = -((Math.max(s.top, 0) / window.innerHeight) * 2 - 1)
  out.bottom = -((Math.min(s.bottom, window.innerHeight) / window.innerHeight) * 2 - 1)
  return s.height
}

/**
 * True while the pointer is inside the presented card or the gap beside it. A card
 * that slides to open the gap can leave a still cursor in the gap; this keeps that
 * from counting as "hover ended" (which would close the gap and loop).
 */
export function roomHoldsPointer(room: Room, hovered: Element | null, x: number, y: number): boolean {
  const { slot } = room
  if (!hovered || !open.has(room) || (hovered !== slot.left && hovered !== slot.right)) return false
  const s = slotClientRect(slot)
  const c = hovered.getBoundingClientRect()
  return (
    x >= Math.min(s.left, c.left) && x <= Math.max(s.right, c.right) &&
    y >= Math.min(s.top, c.top) && y <= Math.max(s.bottom, c.bottom)
  )
}
