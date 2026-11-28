/**
 * Retargets the Mixamo FBX clips in models/ onto the Avaturn skeleton in public/model.glb
 * and writes only the animation data to public/animations/clips.json.
 *
 *   node scripts/convert-animations.mjs
 *
 * Why not load the FBX files in the browser: each one carries a full skinned mesh
 * (~12 MB together) and uses different bone rest orientations than the GLB, so the
 * raw local rotations would twist the avatar. Both rigs are in T-pose, so each bone's
 * world-space rotation *relative to rest* is transferred instead:
 *
 *   world_target(t) = world_source(t) · world_source_rest⁻¹ · world_target_rest
 *   local_target(t) = parent_world_target(t)⁻¹ · world_target(t)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'

// FBXLoader touches a few browser globals for embedded textures; animation data doesn't need them.
globalThis.self ??= globalThis
globalThis.window ??= globalThis
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }) }

/*
 * Left/right in the clip keys are SCREEN directions for a character facing the camera
 * (+Z), i.e. left = world -X. Mixamo file names don't follow one convention:
 *  - "Pointing-standing-left" points with the right hand to the character's own left = screen right.
 *  - "Left Strafe" and "right Strafe (1)" are the same clip (the second one slower);
 *    both travel to screen left.
 * So each directional clip states the direction it must have (`travel` for root motion,
 * `point` for the raised hand). The direction is measured from the FBX, and a clip that
 * goes the wrong way is mirrored, so a mislabelled export can't make the avatar
 * moonwalk or point away from a card.
 *
 *  inPlace  remove the hips' horizontal drift, so the scene moves the avatar instead
 *  trim     [start, end] seconds of the source to keep
 */
const CLIPS = {
  idle: { file: 'Idle.fbx' },
  run: { file: 'Running.fbx' },
  wave: { file: 'Waving.fbx' },
  look: { file: 'Looking.fbx' },
  lookLeft: { file: 'Looking Left.fbx' },
  lookRight: { file: 'Looking Right.fbx' },
  sit: { file: 'Male Sitting Pose.fbx' }, // baked as before, not used by the avatar any more
  box: { file: 'Box Idle.fbx' },
  strafeLeft: { file: 'Left Strafe.fbx', travel: -1, inPlace: true },
  strafeRight: { file: 'right Strafe (1).fbx', travel: 1, inPlace: true },
  // Standing pointing: the moving clip raises the arm (trimmed where it reaches the
  // hold, which is the first frame of the matching still clip); the still clip loops
  // that hold for as long as the card is presented.
  pointLeft: { file: 'Pointing-standing-right.fbx', point: -1, trim: [0, 1.15] },
  pointRight: { file: 'Pointing-standing-left.fbx', point: 1, trim: [0, 1.15] },
  pointLeftHold: { file: 'Pointing-standing-still-right.fbx', point: -1 },
  pointRightHold: { file: 'Pointing-standing-still-left.fbx', point: 1 },
}
/** Mixamo bind pose of the new exports. Only used to check rest poses; never exported. */
const REFERENCE = 'T-Pose.fbx'
const FPS = 30
const DECIMALS = 4

// ── Target skeleton, read straight from the GLB's JSON chunk ──
function readTargetSkeleton(path) {
  const buf = readFileSync(path)
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'))
  const joints = new Set(json.skins[0].joints)
  const parentOf = new Map()
  json.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parentOf.set(c, i)))

  const bones = new Map()
  for (const i of joints) {
    const node = json.nodes[i]
    const parent = parentOf.get(i)
    bones.set(node.name, {
      name: node.name,
      parent: joints.has(parent) ? json.nodes[parent].name : null,
      restQ: new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
      restT: new THREE.Vector3(...(node.translation ?? [0, 0, 0])),
    })
  }
  // Parents before children, so world rotations can be accumulated in one pass
  const ordered = []
  const visit = (b) => {
    if (ordered.includes(b)) return
    if (b.parent) visit(bones.get(b.parent))
    ordered.push(b)
  }
  bones.forEach(visit)

  // The Armature root has no transform, so the hips' parent world is identity
  const worldRest = new Map()
  for (const b of ordered) {
    const pw = b.parent ? worldRest.get(b.parent) : new THREE.Quaternion()
    worldRest.set(b.name, pw.clone().multiply(b.restQ))
  }
  return { ordered, worldRest, hips: bones.get('Hips') }
}

function loadFbx(path) {
  const buf = readFileSync(path)
  const warn = console.warn
  console.warn = () => {}
  const group = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
  console.warn = warn
  return group
}

const strip = (name) => name.replace(/^mixamorig\d*:?/, '')
const round = (n) => +n.toFixed(DECIMALS)
/** LeftArm ↔ RightArm etc.; spine, neck and head map to themselves. */
const mirrorName = (name) =>
  name.startsWith('Left') ? 'Right' + name.slice(4) : name.startsWith('Right') ? 'Left' + name.slice(5) : name

function loadClip(fbxPath) {
  const group = loadFbx(fbxPath)
  const source = new Map()
  group.traverse((o) => o.isBone && source.set(strip(o.name), o))
  // Read before the mixer touches anything: this is the file's bind pose
  group.updateMatrixWorld(true)
  const srcWorldRest = new Map()
  for (const [name, bone] of source) srcWorldRest.set(name, bone.getWorldQuaternion(new THREE.Quaternion()))
  const srcHipsRest = source.get('Hips').getWorldPosition(new THREE.Vector3())
  return { group, clip: group.animations[0], source, srcWorldRest, srcHipsRest }
}

function holdLastFrame(action) {
  action.setLoop(THREE.LoopOnce, 1)
  action.clampWhenFinished = true
  return action
}

/** Largest bind-pose rotation difference to the reference T-pose, in degrees. */
function restDeviation(src, ref) {
  let max = 0
  let bone = ''
  for (const [name, q] of src.srcWorldRest) {
    const r = ref.srcWorldRest.get(name)
    if (!r) continue
    const a = q.angleTo(r)
    if (a > max) [max, bone] = [a, name]
  }
  return { degrees: THREE.MathUtils.radToDeg(max), bone }
}

/**
 * Screen direction of a clip, measured on the source rig (which faces +Z):
 *  travel  sign of the hips' x displacement over the clip
 *  point   sign of the highest-raised hand's x offset from the hips at its peak
 */
function measureDirection({ group, clip, source }, [from, to]) {
  const mixer = new THREE.AnimationMixer(group)
  holdLastFrame(mixer.clipAction(clip)).play()
  const hips = source.get('Hips')
  const p = new THREE.Vector3()
  const h = new THREE.Vector3()
  let startX = 0
  let endX = 0
  let peak = -Infinity
  let pointX = 0
  const steps = 60
  for (let i = 0; i <= steps; i++) {
    mixer.setTime(from + ((to - from) * i) / steps)
    group.updateMatrixWorld(true)
    hips.getWorldPosition(h)
    if (i === 0) startX = h.x
    endX = h.x
    for (const hand of ['LeftHand', 'RightHand']) {
      source.get(hand).getWorldPosition(p)
      if (p.y - h.y > peak) [peak, pointX] = [p.y - h.y, p.x - h.x]
    }
  }
  mixer.stopAllAction()
  return { travel: Math.sign(endX - startX), point: Math.sign(pointX) }
}

function retarget({ group, clip, source, srcWorldRest, srcHipsRest }, target, { mirror = false, inPlace = false, trim } = {}) {
  const srcHips = source.get('Hips')
  // Leg-length ratio: scales hip travel (crouches, bounces) to the avatar's proportions
  const heightScale = target.hips.restT.y / srcHipsRest.y

  const mixer = new THREE.AnimationMixer(group)
  const action = mixer.clipAction(clip)
  // A looping action wraps setTime(duration) back to frame 0. That is harmless for the
  // original clips (cycles end where they start), but root drift and trims need the
  // real last frame. Kept to the new options so the existing clips bake byte-identical.
  if (inPlace || trim) holdLastFrame(action)
  action.play()

  const [from, to] = trim ?? [0, clip.duration]
  const duration = to - from
  const frames = Math.max(1, Math.round(duration * FPS))
  const times = []
  const rot = new Map(target.ordered.map((b) => [b.name, []]))
  const hipsPos = []
  const prev = new Map()

  const srcWorld = new THREE.Quaternion()
  const delta = new THREE.Quaternion()
  const worldNow = new Map()
  const hipsNow = new THREE.Vector3()

  for (let f = 0; f <= frames; f++) {
    const t = Math.min(f / FPS, duration)
    times.push(round(t))
    mixer.setTime(from + t)
    group.updateMatrixWorld(true)

    for (const b of target.ordered) {
      const parentWorld = b.parent ? worldNow.get(b.parent) : new THREE.Quaternion()
      // Mirrored: drive each bone from its opposite-side twin, reflected across x = 0
      const srcName = mirror ? mirrorName(b.name) : b.name
      const src = source.get(srcName)
      let world
      if (src) {
        src.getWorldQuaternion(srcWorld)
        delta.copy(srcWorld).multiply(srcWorldRest.get(srcName).clone().invert())
        // Reflecting a rotation across the x = 0 plane: (x, y, z, w) → (x, -y, -z, w)
        if (mirror) delta.set(delta.x, -delta.y, -delta.z, delta.w)
        world = delta.clone().multiply(target.worldRest.get(b.name))
      } else {
        world = parentWorld.clone().multiply(b.restQ)
      }
      worldNow.set(b.name, world)

      const local = parentWorld.clone().invert().multiply(world).normalize()
      // Keep consecutive keys in the same hemisphere so interpolation never flips
      const last = prev.get(b.name)
      if (last && last.dot(local) < 0) local.set(-local.x, -local.y, -local.z, -local.w)
      prev.set(b.name, local.clone())
      rot.get(b.name).push(...local.toArray().map(round))
    }

    srcHips.getWorldPosition(hipsNow)
    const d = hipsNow.sub(srcHipsRest).multiplyScalar(heightScale)
    if (mirror) d.x = -d.x
    hipsPos.push(target.hips.restT.clone().add(d))
  }

  // In place: subtract the straight-line drift from first to last frame. A locomotion
  // cycle ends where the next one starts, so the loop stays seamless; the drift's rate
  // is how fast the feet travel, which the scene uses to match playback to real speed.
  let rootSpeed = 0
  if (inPlace) {
    const drift = hipsPos[frames].clone().sub(hipsPos[0])
    drift.y = 0
    rootSpeed = drift.length() / duration
    hipsPos.forEach((p, f) => p.addScaledVector(drift, -f / frames))
  }

  const tracks = [new THREE.VectorKeyframeTrack('Hips.position', times, hipsPos.flatMap((p) => p.toArray().map(round)))]
  for (const b of target.ordered) {
    if (!source.has(mirror ? mirrorName(b.name) : b.name)) continue
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, rot.get(b.name)))
  }
  return { clip: new THREE.AnimationClip(clip.name, duration, tracks), frames, rootSpeed }
}

const target = readTargetSkeleton('public/model.glb')
const reference = loadClip(`models/${REFERENCE}`)
const clips = {}
const meta = {}
for (const [key, { file, travel, point, inPlace, trim }] of Object.entries(CLIPS)) {
  const src = loadClip(`models/${file}`)
  const range = trim ?? [0, src.clip.duration]
  const notes = []

  let mirror = false
  if (travel || point) {
    const measured = measureDirection(src, range)
    const want = travel ? ['travel', travel] : ['point', point]
    if (measured[want[0]] !== want[1]) {
      mirror = true
      notes.push(`mirrored (${want[0]} measured ${measured[want[0]] < 0 ? 'left' : 'right'})`)
    }
  }
  const rest = restDeviation(src, reference)
  if (rest.degrees > 1) notes.push(`bind pose ${rest.degrees.toFixed(0)}° from ${REFERENCE} at ${rest.bone}`)

  const { clip, frames, rootSpeed } = retarget(src, target, { mirror, inPlace, trim })
  clip.name = key
  clips[key] = THREE.AnimationClip.toJSON(clip)
  if (inPlace) {
    meta[key] = { rootSpeed: round(rootSpeed) }
    notes.push(`root ${rootSpeed.toFixed(2)} m/s`)
  }
  console.log(
    `${key.padEnd(12)} ${file.padEnd(24)} ${clip.duration.toFixed(2)}s  ${String(frames + 1).padStart(3)} frames  ${clip.tracks.length} tracks  ${notes.join(', ')}`
  )
}

mkdirSync('public/animations', { recursive: true })
writeFileSync('public/animations/clips.json', JSON.stringify({ clips, meta }))
console.log('wrote public/animations/clips.json')
