'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { measureElement, nearestCard, releaseHold, sceneState, setAvatarFront, type NdcRect } from '@/lib/sceneState'
import {
  closeAllRooms,
  closeRoom,
  gridGap,
  measureSlot,
  openRoom,
  planSlot,
  roomHoldsPointer,
  type Room,
  type Slot,
} from '@/lib/cardRoom'
import { LANE, type Framing } from './framing'

interface CharacterAvatarProps {
  framing: Framing
  /** Wide screens: leave the hero for the right-hand lane, run on scroll, react to cards. */
  follow: boolean
  reducedMotion: boolean
}

const MODEL_URL = '/model.glb'
/** Mixamo clips retargeted onto this skeleton by scripts/convert-animations.mjs */
const CLIPS_URL = '/animations/clips.json'

/*
 * Left/right in clip names are screen directions (see scripts/convert-animations.mjs,
 * which measures and, if needed, mirrors each directional clip):
 *   strafeLeft     ← Left Strafe.fbx                    strafeRight     ← right Strafe (1).fbx (mirrored)
 *   pointLeft      ← Pointing-standing-right.fbx        pointRight      ← Pointing-standing-left.fbx
 *   pointLeftHold  ← Pointing-standing-still-right.fbx  pointRightHold  ← Pointing-standing-still-left.fbx
 * Mixamo names the pointing clips after the character's own side, which is the
 * viewer's opposite. T-Pose.fbx is only a reference for the converter and is never loaded.
 */
type ClipName =
  | 'idle' | 'run' | 'wave' | 'look' | 'lookLeft' | 'lookRight' | 'box'
  | 'strafeLeft' | 'strafeRight' | 'pointLeft' | 'pointRight' | 'pointLeftHold' | 'pointRightHold'
type ClipsFile = {
  clips: Record<ClipName, THREE.AnimationClipJSON>
  /** Locomotion clips baked in place: how fast their feet travel at scale 1 */
  meta?: Partial<Record<ClipName, { rootSpeed: number }>>
}
/** Gestures that play through once and hold their last frame. */
const ONE_SHOT = new Set<ClipName>(['look', 'lookLeft', 'lookRight', 'pointLeft', 'pointRight'])
/**
 * Held poses that loop back and forth: the still pointing clips end ~1 cm away from
 * where they start, so a plain loop would snap every 0.6 s and read as a twitch.
 */
const PING_PONG = new Set<ClipName>(['pointLeftHold', 'pointRightHold'])
/** Clips with the arm raised toward a card: lowered before walking off. */
const POINTING = new Set<ClipName>(['pointLeft', 'pointRight', 'pointLeftHold', 'pointRightHold'])
const LOCOMOTION = new Set<ClipName>(['run', 'strafeLeft', 'strafeRight'])
const FADE = 0.35
/** Longest frame step fed to the mixer and the behaviour clock, in seconds */
const MAX_DT = 0.05
/** One Waving.fbx cycle (1.2 s) plus a little settle time */
const WAVE_SECONDS = 1.3
/** Time to lower a pointing arm before walking off, so it never drops mid-stride */
const LOWER_SECONDS = 0.35
/** Walk speed limits in world units per second (times the avatar's scale) */
const RUN_SPEED = 1.5
const STRAFE_SPEED = 2.1
/** Body turn toward the presented card while pointing. */
const POINT_YAW = 0.3
/** Standing height and body half-width in world units at scale 1. */
const HEIGHT = 1.8
const BODY_HALF_WIDTH = 0.26
/** Gap width in body widths, and how far the avatar may shrink to fit a short card row. */
const SLOT_BODY_WIDTHS = 1.6
const MIN_SLOT_SCALE = 0.56
/** The avatar's feet stand this far above a row's bottom edge, in px. */
const FEET_LIFT_PX = 12
/** Most a card of the row above may lift to clear the avatar's head, in px. */
const MAX_LIFT_PX = 80
/** Gaze layer weight per clip; clips with their own head motion get 0. */
const GAZE: Partial<Record<ClipName, number>> = { idle: 1, wave: 0.6, box: 0.5 }

/**
 * Behaviour states. Exactly one is active; the clip follows from the mode:
 *   heroWave · contactWave · greetWave → wave
 *   run → run                walk → strafeLeft/Right (sideways moves) or run (others), idle while stopped
 *   idle → idle (+ glances / box as idle variations)
 *   present → pointLeft/Right (raise the arm once) → pointLeftHold/RightHold (hold it);
 *             box while the cursor is on the avatar
 *
 *   idle ──hover avatar──▶ greetWave ──1 wave──▶ walk(nearest card) ──arrived──▶ present
 *                                    └─no card on screen──▶ keeps waving until the cursor leaves
 *   idle ──hover a card 0.3 s──▶ walk(that card) ──arrived──▶ present
 *   present ──other card of the same gap──▶ present (points the other way)
 *   present ──no card for 1.2 s / pointer away──▶ (lower arm) walk(home) ──arrived──▶ idle
 *   any ──fast scroll──▶ run (walks home in place) ──scroll stops──▶ idle
 *
 * Cards with a neighbour in their row are presented from a gap opened between the two
 * (lib/cardRoom.ts); a card alone in its row is presented from the lane beside the grid.
 */
type Mode = 'idle' | 'run' | 'heroWave' | 'contactWave' | 'greetWave' | 'walk' | 'present'

/**
 * Bones the procedural layers touch (gaze, reach). They are restored to the clean clip
 * pose at the start of every frame; see `restoreClipPose`.
 */
const LAYERED = ['Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm'] as const

/*
 * Bone-local axes, read from the bind pose (character faces +Z):
 *  - Arms point along local +Y. Local X is the forward axis, so +X lowers an arm out
 *    of T-pose; local Z is vertical, so it swings an arm forward or back
 *    (right arm: -Z is forward). Forearms share these axes.
 *  - Neck/head: +X pitches down, +Y turns toward the viewer's right.
 */
const { clamp, lerp, damp } = THREE.MathUtils
const smootherstep = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)

/**
 * Calibrates the Avaturn materials for a real-time scene.
 *
 * The export marks skin, clothing and shoes as metallicFactor 1. Metals have no
 * diffuse response, so they render dark and speckled. Everything on this model is a
 * dielectric, so metalness goes to 0 and the roughness maps do the work. Hair is
 * exported as alpha BLEND without depth writes, which lets it sort behind the scalp;
 * it keeps blending but now writes depth.
 */
function calibrate(scene: THREE.Object3D, maxAnisotropy: number) {
  const bones: Record<string, THREE.Bone> = {}
  const rest: Record<string, THREE.Quaternion> = {}

  scene.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      bones[obj.name] = obj as THREE.Bone
      // Captured once from the untouched GLB so re-mounts never compound offsets
      rest[obj.name] = (obj.userData.restQuaternion ??= obj.quaternion.clone())
    }
    if (!(obj as THREE.Mesh).isMesh) return

    const mesh = obj as THREE.Mesh
    const name = mesh.name.toLowerCase()
    const isHair = name.includes('hair')

    // Skinned bounds are computed in bind pose and go stale once bones move.
    mesh.frustumCulled = false
    mesh.castShadow = !isHair
    mesh.receiveShadow = true

    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of materials) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue

      mat.metalness = 0
      mat.roughness = name.includes('body') ? 0.78 : 0.92
      mat.envMapIntensity = 0.6

      if (isHair) {
        mat.transparent = true
        mat.alphaTest = 0.08
        mat.depthWrite = true
        mat.side = THREE.DoubleSide
      }

      for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.aoMap]) {
        if (!tex) continue
        tex.anisotropy = maxAnisotropy
        tex.needsUpdate = true
      }
      mat.needsUpdate = true
    }
  })

  return { bones, rest }
}

/** Point on the z = 0 plane (where the avatar stands) under an NDC screen position. */
function ndcToWorld(x: number, y: number, camera: THREE.Camera, out: THREE.Vector3) {
  out.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize()
  const t = -camera.position.z / out.z
  return out.multiplyScalar(t).add(camera.position)
}

/** A floor glow that travels with the avatar (the CSS glows can't follow it). */
function useFloorGlowTexture() {
  return useMemo(() => {
    const size = 128
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    g.addColorStop(0, 'rgba(103, 232, 249, 0.55)')
    g.addColorStop(0.45, 'rgba(129, 140, 248, 0.18)')
    g.addColorStop(1, 'rgba(129, 140, 248, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }, [])
}

type CardTarget = {
  kind: 'card'
  /** The card being presented */
  el: Element
  /** Gap the avatar stands in, or null for the lane beside the grid */
  slot: Slot | null
  room: Room | null
  /** Avatar scale inside the gap, so it fits the row */
  scale: number
  /** Side of the avatar the card is on: -1 screen left, 1 screen right */
  side: -1 | 1
}
type Target = { kind: 'home' } | CardTarget
const HOME: Target = { kind: 'home' }

export function CharacterAvatar({ framing, follow, reducedMotion }: CharacterAvatarProps) {
  const groupRef = useRef<THREE.Group>(null)
  const glowRef = useRef<THREE.Mesh>(null)
  const { scene } = useGLTF(MODEL_URL)
  const clipsJson = useLoader(THREE.FileLoader, CLIPS_URL) as string
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const glowTexture = useFloorGlowTexture()

  const { bones, rest } = useMemo(
    () => calibrate(scene, gl.capabilities.getMaxAnisotropy()),
    [scene, gl]
  )
  const { clips, meta } = useMemo(() => {
    const data = JSON.parse(clipsJson) as ClipsFile
    const clips = Object.values(data.clips).map((c) => {
        const parsed = THREE.AnimationClip.parse(c)
        // The baked keys are rounded to 4 decimals, which leaves |q| slightly off 1.
        // Re-normalise once so every sampled rotation is a true unit quaternion.
        for (const track of parsed.tracks) {
          if (!(track instanceof THREE.QuaternionKeyframeTrack)) continue
          const v = track.values
          for (let i = 0; i < v.length; i += 4) {
            const len = Math.hypot(v[i], v[i + 1], v[i + 2], v[i + 3]) || 1
            v[i] /= len
            v[i + 1] /= len
            v[i + 2] /= len
            v[i + 3] /= len
          }
        }
        return parsed
      })
    return { clips, meta: data.meta ?? {} }
  }, [clipsJson])
  /*
   * The mixer is advanced at the top of this component's own useFrame (not drei's
   * useAnimations, which passes the raw frame delta). That keeps the order explicit:
   * mixer → restore clean clip pose → layers. And the delta is clamped: after the tab
   * was in the background, the first frame's delta spans the whole time away, which
   * would finish crossfades and one-shot gestures in a single jump.
   */
  const mixer = useMemo(() => new THREE.AnimationMixer(new THREE.Object3D()), [])
  const actions = useMemo(() => {
    const out = {} as Partial<Record<ClipName, THREE.AnimationAction | null>>
    for (const c of clips) {
      // Created on first use, once the group (the binding root) is mounted; cached by the mixer
      Object.defineProperty(out, c.name, {
        enumerable: true,
        get: () => (groupRef.current ? mixer.clipAction(c, groupRef.current) : null),
      })
    }
    return out
  }, [clips, mixer])
  useEffect(() => {
    const root = groupRef.current
    return () => {
      mixer.stopAllAction()
      for (const c of clips) mixer.uncacheClip(c)
      if (root) mixer.uncacheRoot(root)
    }
  }, [clips, mixer])

  // ── Clip layer: exactly one action owns the skeleton, plus at most the one fading out ──
  const clip = useRef({ current: null as ClipName | null }).current

  /** Crossfade length: footwork and raise → hold (the same pose) are quick. */
  const fadeFor = (from: ClipName | null, to: ClipName) => {
    if (LOCOMOTION.has(to) || (from !== null && LOCOMOTION.has(from))) return 0.25
    if (to === 'pointLeftHold' || to === 'pointRightHold') return 0.2
    return FADE
  }

  const play = (name: ClipName, fade = FADE) => {
    if (clip.current === name) return
    const next = actions[name]
    if (!next) return
    const prev = clip.current ? actions[clip.current] : null

    // Anything still fading from an earlier switch is stopped outright, so no third
    // action can pull on the head/neck/spine while this crossfade runs.
    for (const action of Object.values(actions)) {
      if (action && action !== next && action !== prev) action.stop()
    }

    next.reset()
    next.setEffectiveTimeScale(1)
    next.setEffectiveWeight(1)
    if (ONE_SHOT.has(name)) {
      next.setLoop(THREE.LoopOnce, 1)
      next.clampWhenFinished = true
    } else if (PING_PONG.has(name)) {
      next.setLoop(THREE.LoopPingPong, Infinity)
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity)
    }
    next.play()
    if (prev) prev.crossFadeTo(next, fade, false)
    else next.fadeIn(fade)
    clip.current = name
  }

  useEffect(() => {
    play('idle', 0)
    // Reduced motion: hold the first idle frame instead of animating
    mixer.timeScale = reducedMotion ? 0 : 1
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actions, mixer, reducedMotion])

  /*
   * Clean-base bookkeeping for the layered bones.
   *
   * THREE.PropertyMixer only writes a bone when its sampled value differs from the
   * previous frame's (PropertyMixer.apply, "value has changed -> update scene graph").
   * On frames where it skips, the bone still holds last frame's clip·layer result, and
   * applying the layers again stacks them: measured on the idle clip with a still
   * cursor, Spine2 was skipped on 15.7 % of frames, Neck 3.3 %, Head 1 %, which is the
   * jitter. So each frame starts by detecting a skipped write and restoring the clean
   * clip pose; layers are then applied exactly once on top of it.
   */
  const layers = useMemo(
    () =>
      Object.fromEntries(
        LAYERED.map((n) => [n, { base: new THREE.Quaternion(), applied: new THREE.Quaternion(), ready: false }])
      ) as Record<(typeof LAYERED)[number], { base: THREE.Quaternion; applied: THREE.Quaternion; ready: boolean }>,
    []
  )

  const restoreClipPose = () => {
    for (const name of LAYERED) {
      const bone = bones[name]
      if (!bone) continue
      const layer = layers[name]
      if (layer.ready && bone.quaternion.equals(layer.applied)) bone.quaternion.copy(layer.base)
      else layer.base.copy(bone.quaternion)
    }
  }

  const rememberLayeredPose = () => {
    for (const name of LAYERED) {
      const bone = bones[name]
      if (!bone) continue
      layers[name].applied.copy(bone.quaternion)
      layers[name].ready = true
    }
  }

  // ── Behaviour state machine (decides the clip; the clip never decides the behaviour) ──
  const machine = useRef({
    mode: 'heroWave' as Mode,
    /** Set on the first rendered frame: the clock starts before the model has loaded */
    since: -1,
    target: { kind: 'home' } as Target,
    /** Last card hover the machine acted on, so the same hover never retargets twice */
    seenSeq: -1,
    /** Idle variation currently playing, and when it ends */
    glance: null as ClipName | null,
    glanceUntil: -1,
    idleSince: 0,
    /** Hover-to-wave can't retrigger until this time, so the walk home never loops */
    cooldownUntil: 0,
    awayFor: 0,
    /** How the current walk moves: chosen once per walk from its direction */
    gait: null as 'strafe' | 'run' | null,
    /** Walking waits until this time while the avatar lowers its pointing arm */
    lowerUntil: 0,
    /** The pointing gesture has been shown (or interrupted) for this presentation */
    pointed: false,
    /** Gaps the avatar has left; each closes once the avatar is clear of it */
    leaving: [] as { target: CardTarget; at: number }[],
  }).current

  const enter = (mode: Mode, t: number) => {
    machine.mode = mode
    machine.since = t
    machine.awayFor = 0
    machine.pointed = false
  }

  /** Start walking; a pointing avatar lowers its arm first. */
  const depart = (t: number) => {
    if (clip.current && POINTING.has(clip.current)) machine.lowerUntil = t + LOWER_SECONDS
    enter('walk', t)
  }

  /** Let go of the current card: its gap starts closing and stops holding the pointer. */
  const leaveTarget = (t: number) => {
    const cur = machine.target
    if (cur.kind === 'card' && cur.room) machine.leaving.push({ target: cur, at: t })
    releaseHold()
    machine.target = HOME
    machine.gait = null
  }

  useEffect(
    () => () => {
      closeAllRooms()
      releaseHold()
      setAvatarFront(false)
    },
    []
  )

  // ── Smoothed inputs and walking state (world units on the z = 0 plane) ──
  const s = useRef({
    px: 0, py: 0,
    hero: 0, heroTurn: 0,
    lastScrollY: -1, runScore: 0, running: false,
    focus: 0, fx: 0, fy: 0, cardSince: -1, cardLostAt: -10,
    /** Hover sequence last seen, and when it started: each card needs its own dwell */
    seq: -1, seqAt: 0,
    hoverFor: 0,
    entry: 0,
    turn: 0, lookTurn: 0, gazeW: 0, reach: 0,
    hoverStart: 0,
    /** Extra scale while standing in a gap (1 elsewhere), and screen px per world unit */
    slot: 1, pxPerWorld: 0, glow: 1,
    /** Own clock (seconds of rendered time) and the last resume handled */
    now: 0, resumeSeq: 0,
    // Lane position and velocity; initialised to "home" on the first lane frame
    ax: NaN, ay: NaN, vx: 0, vy: 0,
  }).current

  const tmp = useMemo(
    () => ({
      v: new THREE.Vector3(),
      top: new THREE.Vector3(),
      side: new THREE.Vector3(),
      feet: new THREE.Vector3(),
      world: new THREE.Vector3(),
      euler: new THREE.Euler(),
      quat: new THREE.Quaternion(),
      target: new THREE.Quaternion(),
      rect: { left: 0, right: 0, top: 0, bottom: 0 } as NdcRect,
      slotRect: { left: 0, right: 0, top: 0, bottom: 0 } as NdcRect,
    }),
    []
  )

  /**
   * How wide a gap to open in `slot`'s row, how small the avatar must be to fit the row,
   * and how far the row above must lift so the avatar's head clears it.
   */
  const roomSize = (slot: Slot) => {
    const rowPx = slot.left.getBoundingClientRect().height
    const standingPx = HEIGHT * LANE.scale * s.pxPerWorld
    const scale = standingPx > 0 ? clamp((rowPx * 0.95) / standingPx, MIN_SLOT_SCALE, 1) : 1
    const bodyPx = 2 * BODY_HALF_WIDTH * LANE.scale * scale * s.pxPerWorld
    const gap = gridGap(slot)
    // Feet stand slightly above the row's bottom edge (see gapSpot); keep ~10 px of air over the head
    const headroom = standingPx * scale + FEET_LIFT_PX + 10 - rowPx - gap
    return {
      scale,
      px: Math.max(0, Math.round(bodyPx * SLOT_BODY_WIDTHS - gap)),
      lift: slot.above.length ? Math.round(clamp(headroom, 0, MAX_LIFT_PX)) : 0,
    }
  }

  /**
   * Make `el` the card to present. 'side' means the avatar keeps its gap and only
   * turns to the other card beside it; 'moved' means it has somewhere new to walk.
   */
  const goToCard = (el: Element, t: number): 'moved' | 'side' | 'same' => {
    const cur = machine.target
    if (cur.kind === 'card') {
      if (cur.slot && (el === cur.slot.left || el === cur.slot.right)) {
        const side = el === cur.slot.left ? -1 : 1
        const changed = side !== cur.side
        cur.el = el
        cur.side = side
        return changed ? 'side' : 'same'
      }
      if (!cur.slot && cur.el === el) return 'same'
    }
    leaveTarget(t)

    // Back to a gap that is still closing: reopen it instead of planning a new one
    const i = machine.leaving.findIndex(({ target }) => target.slot && (el === target.slot.left || el === target.slot.right))
    let next: CardTarget
    if (i >= 0) {
      const old = machine.leaving.splice(i, 1)[0].target
      next = { ...old, el, side: el === old.slot!.left ? -1 : 1 }
    } else {
      const slot = planSlot(el)
      const size = slot ? roomSize(slot) : null
      next = {
        kind: 'card',
        el,
        slot,
        room: slot && size ? openRoom(slot, size.px, size.lift) : null,
        scale: size?.scale ?? 1,
        side: slot && el === slot.right ? 1 : -1,
      }
    }
    machine.target = next
    const room = next.room
    if (room) sceneState.hold = (x, y) => roomHoldsPointer(room, sceneState.focus.el, x, y)
    machine.gait = null
    return 'moved'
  }

  /** Post-multiply a bone's clean clip rotation by a local Euler offset. */
  const addLocal = (name: string, x: number, y: number, z: number) => {
    const bone = bones[name]
    if (!bone) return
    bone.quaternion.multiply(tmp.quat.setFromEuler(tmp.euler.set(x, y, z)))
  }

  /** Blend a bone from its clean clip rotation toward rest·offset by weight w. */
  const blendToRest = (name: string, x: number, y: number, z: number, w: number) => {
    const bone = bones[name]
    if (!bone || w <= 0) return
    tmp.target.copy(rest[name]).multiply(tmp.quat.setFromEuler(tmp.euler.set(x, y, z)))
    bone.quaternion.slerp(tmp.target, w)
  }

  useFrame((state, delta) => {
    const group = groupRef.current
    if (!group) return

    const dt = Math.min(delta, MAX_DT)
    mixer.update(dt)
    restoreClipPose()

    // Behaviour time only advances while frames render, so timers pause with the tab
    // instead of all expiring at once when it comes back
    s.now += dt
    const t = s.now
    if (s.resumeSeq !== sceneState.resumeSeq) {
      // Back from a hidden tab / blurred window: hover and focus were cleared by
      // sceneState; restart the scroll-speed baseline so the scroll jump isn't a "run"
      s.resumeSeq = sceneState.resumeSeq
      s.lastScrollY = -1
      s.runScore = 0
      s.running = false
    }
    const live = !reducedMotion
    const focus = sceneState.focus

    // ── Inputs ──
    s.px = damp(s.px, sceneState.pointerX, 3.5, dt)
    s.py = damp(s.py, sceneState.pointerY, 3.5, dt)
    s.entry = live ? damp(s.entry, 1, 2.2, dt) : 1

    const heroTarget = follow ? sceneState.heroProgress : 0
    s.hero = live ? damp(s.hero, heroTarget, 5, dt) : heroTarget > 0.5 ? 1 : 0
    s.heroTurn = live && !follow ? damp(s.heroTurn, sceneState.heroProgress, 6, dt) : 0
    const inLane = follow && s.hero > 0.9

    // Scroll speed with hysteresis, so the run state doesn't flicker on and off
    const scrollY = sceneState.scrollY
    if (s.lastScrollY < 0) s.lastScrollY = scrollY
    const speed = Math.abs(scrollY - s.lastScrollY) / dt
    s.lastScrollY = scrollY
    s.runScore = damp(s.runScore, live && follow && s.hero > 0.6 ? clamp((speed - 150) / 1300, 0, 1) : 0, 5, dt)
    if (!s.running && s.runScore > 0.3) s.running = true
    else if (s.running && s.runScore < 0.08) s.running = false

    // Card focus survives 250 ms of "no card", so crossing the gap between two cards
    // never registers as leaving one and entering the next.
    const cardNow = live && follow && focus.active && focus.kind === 'card'
    if (cardNow) {
      if (s.cardSince < 0) s.cardSince = t
      s.cardLostAt = t
    } else if (t - s.cardLostAt > 0.25) {
      s.cardSince = -1
    }
    const cardHeld = s.cardSince >= 0
    if (focus.seq !== s.seq) {
      s.seq = focus.seq
      s.seqAt = t
    }
    const contactHeld = live && focus.active && focus.kind === 'wave'
    if (focus.active) {
      // Re-measured every frame: the card may be sliding aside to open a gap, or scrolling
      if (focus.el) focus.gridRight = measureElement(focus.el, focus.rect)
      s.fx = damp(s.fx, (focus.rect.left + focus.rect.right) / 2, 8, dt)
      s.fy = damp(s.fy, (focus.rect.top + focus.rect.bottom) / 2, 8, dt)
    }

    // ── Screen footprint of the avatar at its current position ──
    const tgt0 = machine.target
    const inGap = tgt0.kind === 'card' && tgt0.slot !== null && (machine.mode === 'walk' || machine.mode === 'present')
    s.slot = live ? damp(s.slot, inGap ? (tgt0 as CardTarget).scale : 1, 3, dt) : 1
    const scale = lerp(1, LANE.scale, smootherstep(clamp(s.hero, 0, 1))) * s.slot
    const footprint = (wx: number, wy: number) => {
      tmp.feet.set(wx, wy, 0).project(camera)
      tmp.top.set(wx, wy + HEIGHT * scale, 0).project(camera)
      tmp.side.set(wx + BODY_HALF_WIDTH * scale, wy, 0).project(camera)
      return { halfW: Math.abs(tmp.side.x - tmp.feet.x), height: tmp.top.y - tmp.feet.y }
    }

    // Lane "home" in world space, recomputed every frame so resizes are respected
    const home = ndcToWorld(LANE.ndcX, 0, camera, tmp.world)
    const homeX = home.x
    if (Number.isNaN(s.ax)) {
      s.ax = homeX
      s.ay = LANE.y
    }
    // Screen px per world unit on the avatar's plane, for sizing gaps between cards
    tmp.feet.set(homeX, 0, 0).project(camera)
    tmp.side.set(homeX + 1, 0, 0).project(camera)
    s.pxPerWorld = ((tmp.side.x - tmp.feet.x) * state.size.width) / 2

    /** Spot beside a card's grid, in the lane: chest level with the card's middle. */
    const laneSpot = (gridRight: number, rect: NdcRect) => {
      const { halfW, height } = footprint(s.ax, s.ay)
      const ndcX = clamp(gridRight + LANE.cardGapNdc + halfW, LANE.edgeNdcX + halfW * 0.6, LANE.maxNdcX)
      const centre = (rect.top + rect.bottom) / 2
      const feetNdcY = clamp(centre - height * 0.62, -0.88, 0.8 - height)
      return { ndcX, feetNdcY }
    }

    /** Spot in a gap between two cards: centred in it, feet on the row's (visible) bottom. */
    const gapSpot = (slot: Slot) => {
      const { height } = footprint(s.ax, s.ay)
      measureSlot(slot, tmp.slotRect)
      const ndcX = (tmp.slotRect.left + tmp.slotRect.right) / 2
      const feetNdcY = clamp(tmp.slotRect.bottom + (FEET_LIFT_PX / state.size.height) * 2, -0.88, 0.8 - height)
      return { ndcX, feetNdcY }
    }

    // ── Behaviour transitions: one place, fixed priority ──
    if (machine.since < 0) machine.since = t
    const inMode = t - machine.since

    if (live) {
      // Fast scrolling wins from any state: run in place and drift back home
      if (s.running && machine.mode !== 'run') {
        leaveTarget(t)
        enter('run', t)
      }

      // A card hovered for 300 ms (and not the one already acted on) becomes the target.
      // The dwell is per card, so sweeping the cursor across a row doesn't open and
      // close a gap at every card it passes.
      const cardReady =
        inLane && cardNow && t - s.seqAt > 0.3 && focus.seq !== machine.seenSeq
      const canRetarget = machine.mode === 'idle' || machine.mode === 'present' || machine.mode === 'walk'

      switch (machine.mode) {
        case 'run':
          if (!s.running) enter('walk', t)
          break
        case 'heroWave':
          // Load greeting (one double wave), or held while the cursor stays on the avatar
          if (inMode > WAVE_SECONDS * 2 && s.hoverFor === 0) enter('idle', t)
          break
        case 'contactWave':
          // Straight into the avatar greeting if the cursor is on it, so the wave carries on
          if (!contactHeld && inMode > WAVE_SECONDS) enter(s.hoverFor > 0.12 ? 'greetWave' : 'idle', t)
          break
        case 'greetWave':
          if (inMode > WAVE_SECONDS) {
            const el = nearestCard()
            if (el) {
              goToCard(el, t)
              enter('walk', t)
            } else if (s.hoverFor === 0) {
              // No card to show (e.g. at the contact section): like the hero greeting, keep
              // waving while the cursor stays on the avatar. Dropping to idle here made the
              // still-hovered avatar re-enter greetWave and restart the wave every cycle.
              enter('idle', t)
            }
          }
          break
        case 'idle':
          if (contactHeld) enter('contactWave', t)
          else if (s.hoverFor > 0.12 && t > machine.cooldownUntil) enter(inLane ? 'greetWave' : 'heroWave', t)
          break
        case 'present':
          // Leave once no card has been hovered for a while, or the cursor wanders far off
          machine.awayFor = !cardHeld ? machine.awayFor + dt : 0
          if (machine.awayFor > 1.2 || inMode > 12) {
            leaveTarget(t)
            depart(t)
          }
          break
      }

      if (cardReady && canRetarget && focus.el) {
        machine.seenSeq = focus.seq
        const change = goToCard(focus.el, t)
        if (change === 'moved' && machine.mode !== 'walk') depart(t)
        // Same gap, the card on its other side: stay put and point the other way
        else if (change === 'side' && machine.mode === 'present') enter('present', t)
      }

      // Scrolling back into the hero always resets to a standing state at home
      if (!inLane && (machine.mode === 'walk' || machine.mode === 'present')) {
        leaveTarget(t)
        enter('idle', t)
      }
    }
    const target = machine.target
    const walkingHome = target.kind === 'home'

    // ── Walking: velocity-limited lerp toward the target, so it accelerates and settles ──
    let tx = homeX
    let ty = LANE.y
    if (target.kind === 'card') {
      // Resolved every frame from the live layout, so the spot follows scrolling and the gap opening
      const spot = target.slot ? gapSpot(target.slot) : laneSpot(measureElement(target.el, tmp.rect), tmp.rect)
      const w = ndcToWorld(spot.ndcX, spot.feetNdcY, camera, tmp.world)
      tx = w.x
      ty = w.y
    }
    if (!live) {
      s.ax = tx
      s.ay = ty
      s.vx = s.vy = 0
    } else if (machine.mode === 'present') {
      // Arrived: stay on the spot while the page scrolls or the gap settles, without striding
      s.ax = damp(s.ax, tx, 10, dt)
      s.ay = damp(s.ay, ty, 10, dt)
      s.vx = s.vy = 0
    } else if (t < machine.lowerUntil) {
      // Lowering the pointing arm; set off once it is down
      s.vx = s.vy = 0
    } else {
      const dx = tx - s.ax
      const dy = ty - s.ay
      // Sideways moves strafe facing the viewer; anything with real vertical travel runs
      if (machine.mode === 'walk' && machine.gait === null) {
        machine.gait =
          actions.strafeLeft && actions.strafeRight && Math.abs(dx) > 0.05 && Math.abs(dy) < Math.abs(dx) * 0.6
            ? 'strafe'
            : 'run'
      }
      const dist = Math.hypot(dx, dy)
      const maxSpeed = (machine.mode === 'walk' && machine.gait === 'strafe' ? STRAFE_SPEED : RUN_SPEED) * scale
      const want = dist > 1e-4 ? Math.min(maxSpeed, dist * 3) / dist : 0
      s.vx = damp(s.vx, dx * want, 6, dt)
      s.vy = damp(s.vy, dy * want, 6, dt)
      s.ax += s.vx * dt
      s.ay += s.vy * dt
    }
    const moveSpeed = Math.hypot(s.vx, s.vy)
    const arrived = Math.hypot(tx - s.ax, ty - s.ay) < 0.01 && moveSpeed < 0.05

    if (live && machine.mode === 'walk' && arrived) {
      if (walkingHome) {
        enter('idle', t)
        machine.cooldownUntil = t + 1.5
      } else {
        enter('present', t)
      }
    }

    // ── Placement: hero spot ↔ lane position ──
    const p = smootherstep(clamp(s.hero, 0, 1))
    group.scale.setScalar(scale)
    group.position.set(
      lerp(framing.avatarX, s.ax, p),
      lerp(0, s.ay, p) + (1 - s.entry) * -0.12 - s.heroTurn * 0.18,
      0
    )

    // Hover on the avatar itself (screen-space box), with a 120 ms dwell
    const { halfW } = footprint(group.position.x, group.position.y)
    const onAvatar =
      live &&
      sceneState.pointerInside &&
      Math.abs(sceneState.pointerX - tmp.feet.x) < halfW &&
      sceneState.pointerY > tmp.feet.y &&
      sceneState.pointerY < tmp.top.y
    if (onAvatar && s.hoverFor === 0) s.hoverStart = t
    s.hoverFor = onAvatar ? s.hoverFor + dt : 0

    // Layering: the avatar renders in front of the cards while any part of it is inside
    // a gap (arriving, pointing, leaving) or while it presents a card from the lane, so
    // a pointing hand or a head that reaches past a card edge is never cut off. Anywhere
    // else (crossing behind cards, hero, lane) it stays behind the page as before.
    const avatarNdcX = tmp.feet.x
    const inGapNow = (slot: Slot) => {
      measureSlot(slot, tmp.slotRect)
      const centre = (tmp.slotRect.left + tmp.slotRect.right) / 2
      const half = (tmp.slotRect.right - tmp.slotRect.left) / 2
      return Math.abs(avatarNdcX - centre) <= half + halfW
    }
    let front = live && inLane && target.kind === 'card' && (machine.mode === 'present' || (target.slot !== null && inGapNow(target.slot)))

    // Gaps the avatar has walked out of close once it is clear of them (closing earlier
    // would slide the cards over it)
    for (let i = machine.leaving.length - 1; i >= 0; i--) {
      const { target: old, at } = machine.leaving[i]
      if (!old.slot) continue
      const inside = inGapNow(old.slot)
      if (t - at > 1.6 || !inside) {
        closeRoom(old.room)
        machine.leaving.splice(i, 1)
      } else if (live && inLane) {
        front = true
      }
    }
    setAvatarFront(front)
    // A smaller floor glow while in front, so it doesn't tint the cards beside the gap
    s.glow = damp(s.glow, front ? 0.55 : 1, 6, dt)
    glowRef.current?.scale.set(1.5 * s.glow, 0.75 * s.glow, 1)

    // ── Clip for the current behaviour ──
    const mode = machine.mode
    const sinceMode = t - machine.since
    const striding = moveSpeed > 0.12
    let want: ClipName = 'idle'
    if (!live) want = 'idle'
    else if (mode === 'run') want = 'run'
    else if (mode === 'walk' && striding) {
      want = machine.gait === 'strafe' ? (s.vx < 0 ? 'strafeLeft' : 'strafeRight') : 'run'
    } else if (mode === 'heroWave' || mode === 'greetWave' || mode === 'contactWave') want = 'wave'
    else if (mode === 'present') {
      // Beside the card: raise the arm toward it once (moving clip), then hold the point
      // (still clip) for as long as the card is presented. A cursor that moves onto the
      // avatar after it arrived gets a playful guard instead.
      const right = target.kind === 'card' && target.side > 0
      const point: ClipName = right ? 'pointRight' : 'pointLeft'
      const hold: ClipName = right ? 'pointRightHold' : 'pointLeftHold'
      const pointAction = actions[point]
      const poked = s.hoverFor > 0.3 && s.hoverStart > machine.since
      if (poked && actions.box) {
        want = 'box'
        machine.pointed = true
      } else if (!machine.pointed && pointAction && sinceMode < pointAction.getClip().duration) want = point
      else if (actions[hold]) want = hold
      // Without the pointing clips: stand, and the reach layer below poses the arm
    }

    // Idle variation: after standing still a while with nothing hovered, glance around once
    const restful = mode === 'idle' && !cardHeld && s.hoverFor === 0
    if (!restful) {
      machine.idleSince = t
      machine.glance = null
    } else if (machine.glance && t < machine.glanceUntil) {
      want = machine.glance
    } else if (t - machine.idleSince > 12) {
      const options = (['look', 'lookLeft', 'lookRight', 'box'] as ClipName[]).filter((n) => actions[n])
      machine.glance = options[Math.floor(Math.random() * options.length)]
      machine.glanceUntil = t + (actions[machine.glance]?.getClip().duration ?? 2) + 0.6
      machine.idleSince = t
      want = machine.glance
    }

    if (want !== clip.current) play(want, fadeFor(clip.current, want))
    const current = clip.current
    const runAction = actions.run
    if (runAction && current === 'run') {
      // Walking pace follows actual speed; scroll running follows scroll speed
      runAction.setEffectiveTimeScale(
        mode === 'walk' ? clamp(0.55 + moveSpeed / (RUN_SPEED * scale) * 0.45, 0.55, 1) : 0.85 + s.runScore * 0.5
      )
    } else if (current === 'strafeLeft' || current === 'strafeRight') {
      // Feet keep pace with the actual sideways speed
      const rootSpeed = (meta[current]?.rootSpeed ?? 3) * scale
      actions[current]?.setEffectiveTimeScale(clamp(Math.abs(s.vx) / rootSpeed, 0.55, 1.15))
    }

    // ── Card focus: gaze target while attending a card; the arm reach only while standing idle ──
    const attending = live && inLane && cardHeld && (mode === 'idle' || mode === 'present')
    s.focus = damp(s.focus, attending ? 1 : 0, 4, dt)
    s.reach = damp(s.reach, attending && want === 'idle' ? 1 : 0, 4, dt)

    // Gaze is measured from the chest's screen position
    tmp.v.set(group.position.x, group.position.y + 1.4 * scale, 0).project(camera)
    const lookX = clamp(s.px - tmp.v.x, -1.6, 1.6)
    const lookY = clamp(s.py - tmp.v.y, -1.2, 1.2)
    const fdx = clamp(s.fx - tmp.v.x, -2, 2)
    const fdy = clamp(s.fy - tmp.v.y, -1.5, 1.5)

    // ── Body yaw: every term is damped and bounded ──
    let travelYaw = 0
    if (mode === 'run') travelYaw = LANE.runYaw
    else if (mode === 'walk' && striding) {
      // Running faces the direction of travel, scaled by how sideways the movement is.
      // Strafing keeps facing the viewer: the clip turns the legs itself.
      if (machine.gait !== 'strafe') travelYaw = Math.sign(s.vx) * 1.2 * (Math.abs(s.vx) / (moveSpeed + 1e-6))
    } else if (mode === 'present') {
      const side = target.kind === 'card' ? target.side : -1
      if (POINTING.has(want)) travelYaw = side * POINT_YAW - LANE.yaw
      else if (want === 'box') travelYaw = -LANE.yaw
      else travelYaw = LANE.presentYaw
    }
    s.turn = damp(s.turn, live ? travelYaw : 0, 5, dt)

    // Pointing and the guard have their own head and body motion
    const turnsToLook = mode === 'idle' || (mode === 'present' && want === 'idle')
    const lookTurnTarget = live && turnsToLook ? lerp(lookX * 0.08, clamp(fdx * 0.3, -0.35, 0.35), s.focus) : 0
    s.lookTurn = damp(s.lookTurn, lookTurnTarget, 4, dt)

    group.rotation.y = lerp(framing.baseYaw, LANE.yaw, p) + s.turn + s.lookTurn + s.heroTurn * 0.7

    // ── Layer 1: gaze, applied once on the clean clip pose; weight damped, never switched ──
    const gazeTarget = live ? GAZE[want] ?? 0 : 0
    s.gazeW = damp(s.gazeW, gazeTarget, 6, dt)
    const gx = lerp(lookX, fdx, s.focus)
    const gy = lerp(lookY, fdy, s.focus)
    // Head turns relative to the body, so subtract what the body already turned
    const headYaw = clamp(gx * 0.5 - s.lookTurn, -0.5, 0.5) * s.gazeW
    const headPitch = clamp(-gy * 0.22, -0.25, 0.25) * s.gazeW
    addLocal('Neck', headPitch * 0.35, headYaw * 0.35, 0)
    addLocal('Head', headPitch * 0.65, headYaw * 0.65, 0)
    addLocal('Spine2', 0, clamp(gx * 0.1, -0.1, 0.1) * s.gazeW, 0)

    // ── Layer 2: reach toward the focused card, only when no pointing clip is playing ──
    if (s.reach > 0.001) {
      const f = smootherstep(s.reach)
      const right = fdx <= 0 // card on the viewer's left → the character's right arm
      const raise = clamp(0.35 - fdy * 0.7, -0.2, 1.0) // 0 = horizontal, larger = lower
      const forward = 0.6
      blendToRest(right ? 'RightArm' : 'LeftArm', raise, 0, right ? -forward : forward, f)
      blendToRest(right ? 'RightForeArm' : 'LeftForeArm', 0.12, 0, right ? -0.3 : 0.3, f)
    }

    rememberLayeredPose()
  })

  return (
    <group ref={groupRef} rotation-y={framing.baseYaw}>
      <primitive object={scene} />
      <mesh ref={glowRef} rotation-x={-Math.PI / 2} position-y={0.004} scale={[1.5, 0.75, 1]} renderOrder={-1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={glowTexture} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

useGLTF.preload(MODEL_URL)
useLoader.preload(THREE.FileLoader, CLIPS_URL)
