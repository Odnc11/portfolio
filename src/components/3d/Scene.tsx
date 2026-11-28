'use client'

import { Suspense, useEffect, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import * as THREE from 'three'
import { CharacterAvatar } from './CharacterAvatar'
import { getFraming, type Framing } from './framing'

function CameraRig({ framing }: { framing: Framing }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera

  useEffect(() => {
    camera.position.set(...framing.camera)
    camera.fov = framing.fov
    camera.lookAt(...framing.lookAt)
    camera.updateProjectionMatrix()
  }, [camera, framing])

  return null
}

function Lighting() {
  return (
    <>
      {/* Low ambient floor, tinted to the page's navy so shadows sit in the same space */}
      <ambientLight intensity={0.16} color="#c7d2fe" />
      <hemisphereLight args={['#c7d2fe', '#0b1120', 0.4]} />

      {/* Key — neutral-cool white, high and to the right; the only shadow caster */}
      <directionalLight
        position={[2.5, 4.5, 3.5]}
        intensity={2.3}
        color="#f5f3ff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-2.5}
        shadow-camera-right={2.5}
        shadow-camera-top={3}
        shadow-camera-bottom={-1}
        shadow-camera-near={0.5}
        shadow-camera-far={14}
      />

      {/* Rims — indigo from back-left, cyan from back-right; pick up the page accents on the silhouette */}
      <directionalLight position={[-3, 3, -4]} intensity={3.2} color="#818cf8" />
      <directionalLight position={[3.5, 2, -3]} intensity={1.6} color="#67e8f9" />

      {/* Fill — soft lavender, opposite the key */}
      <directionalLight position={[-3.5, 1.5, 3]} intensity={0.5} color="#e0e7ff" />

      {/* drei's "studio" preset HDR, self-hosted so nothing loads from a third-party CDN at runtime */}
      <Environment files="/hdri/studio_small_03_1k.hdr" />
    </>
  )
}

/** Mounts only after the GLB has resolved inside Suspense. */
function ReadySignal({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady])
  return null
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

interface SceneProps {
  isMobile: boolean
  isTablet: boolean
  follow: boolean
  reducedMotion: boolean
  /** False once nothing 3D is on screen; stops the render loop entirely. */
  active: boolean
  onReady: () => void
}

export default function Scene({ isMobile, isTablet, follow, reducedMotion, active, onReady }: SceneProps) {
  const [supported] = useState(hasWebGL)
  if (!supported) return null

  const framing = getFraming(isMobile, isTablet)

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      frameloop={active ? 'always' : 'never'}
      camera={{ position: framing.camera, fov: framing.fov, near: 0.1, far: 50 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      // R3F defaults the canvas to pointer-events: auto; the layer can sit above the
      // content (see Stage), so it must never take clicks or hovers from the page
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
      }}
    >
      <CameraRig framing={framing} />
      <Suspense fallback={null}>
        <Lighting />
        <CharacterAvatar framing={framing} follow={follow} reducedMotion={reducedMotion} />
        <ReadySignal onReady={onReady} />
      </Suspense>
    </Canvas>
  )
}
