export type Vec3 = [number, number, number]

export interface Framing {
  camera: Vec3
  lookAt: Vec3
  fov: number
  /** World x of the avatar while the hero is on screen. */
  avatarX: number
  /** Resting yaw so the avatar turns slightly toward the hero copy. */
  baseYaw: number
}

export function getFraming(isMobile: boolean, isTablet: boolean): Framing {
  // Mobile: avatar centred and high, hero copy sits over the lower body.
  if (isMobile) return { camera: [0, 1.15, 4.1], lookAt: [0, 0.42, 0], fov: 50, avatarX: 0, baseYaw: 0 }
  if (isTablet) return { camera: [0, 1.05, 3.9], lookAt: [0, 0.88, 0], fov: 44, avatarX: 0.95, baseYaw: -0.12 }
  return { camera: [0, 1.05, 3.7], lookAt: [0, 0.9, 0], fov: 40, avatarX: 1.3, baseYaw: -0.22 }
}

/**
 * The follow lane: on wide screens (Tailwind xl, >= 1280px) the avatar leaves the
 * hero and stands in the right-hand gutter that `.lane-pad` keeps clear of content.
 * Keep `ndcX` in sync with the 22vw padding in globals.css: the lane centre sits at
 * 100vw - 11vw, i.e. NDC 0.78.
 */
export const LANE = {
  ndcX: 0.78,
  /** Left edge of the lane in NDC (100vw - 22vw). */
  edgeNdcX: 0.56,
  /** Rightmost spot the avatar may walk to, so it never clips the viewport edge. */
  maxNdcX: 0.9,
  /** Clearance between a card's grid edge and the avatar's body, in NDC. */
  cardGapNdc: 0.025,
  y: 0.3,
  scale: 0.68,
  yaw: -0.2,
  /** Body turn while running: profile toward the content on the left. */
  runYaw: -1.15,
  /** Body turn while standing beside a card: toward it. */
  presentYaw: -0.45,
}

export const WIDE_MIN_WIDTH = 1280
