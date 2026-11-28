'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { sceneState, setAvatarLayer, trackPointer } from '@/lib/sceneState'
import { useResponsive, usePrefersReducedMotion } from '@/hooks/useResponsive'

gsap.registerPlugin(ScrollTrigger)

const Scene = dynamic(() => import('@/components/3d/Scene'), { ssr: false })

/**
 * Page-level, fixed 3D layer behind all content.
 *
 * Wide screens (>= 1280px, "follow"): the avatar starts in the hero, then moves into
 * the right-hand lane that `.lane-pad` keeps clear, and stays for the whole page.
 * Narrower screens: it lives only in the hero, fades as the hero scrolls away, and
 * the render loop stops once the hero has left the viewport.
 *
 * `--p` (hero scroll progress, 0–1) is written straight to the DOM so the glows can
 * cross-fade without React re-renders.
 *
 * Layers: the root is `display: contents`, so its fixed children join the page's
 * stacking context instead of being trapped in one at z-0. The glows always stay
 * behind the content; the 3D layer does too, except while the avatar stands in a gap
 * between cards (data-front, set from CharacterAvatar): then it renders above the
 * cards, so a pointing hand or a head reaching past a card edge isn't cut off.
 */
export function Stage() {
  const { isMobile, isTablet, isWide } = useResponsive()
  const reducedMotion = usePrefersReducedMotion()
  const rootRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [heroVisible, setHeroVisible] = useState(true)
  const handleReady = useCallback(() => setReady(true), [])
  const follow = isWide

  useEffect(() => trackPointer(), [])

  useEffect(() => {
    const hero = document.getElementById('top')
    if (!hero) return

    const trigger = ScrollTrigger.create({
      trigger: hero,
      start: 'top top',
      end: 'bottom top',
      onUpdate: (self) => {
        sceneState.heroProgress = self.progress
        rootRef.current?.style.setProperty('--p', self.progress.toFixed(3))
      },
      onLeave: () => setHeroVisible(false),
      onEnterBack: () => setHeroVisible(true),
    })

    return () => {
      trigger.kill()
      sceneState.heroProgress = 0
    }
  }, [])

  return (
    <div ref={rootRef} className="contents [--p:0]">
      {/* Hero light pool behind the avatar (its floor glow is a 3D plane that moves with it) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0" style={{ opacity: 'calc(1 - var(--p))' }}>
        <div className="absolute left-1/2 top-[6%] h-[62%] w-[90%] -translate-x-1/2 bg-[radial-gradient(closest-side,rgba(129,140,248,0.22),rgba(103,232,249,0.06)_60%,transparent)] md:left-auto md:right-[5%] md:top-[8%] md:h-[80%] md:w-[42%] md:translate-x-0 lg:right-[8%] lg:w-[34%]" />
      </div>

      {/* Lane glow: takes over once the avatar settles beside the content */}
      {follow && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-y-0 right-0 z-0 w-[22vw]" style={{ opacity: 'var(--p)' }}>
          <div className="absolute inset-x-0 top-[18%] h-[64%] bg-[radial-gradient(closest-side,rgba(129,140,248,0.16),rgba(103,232,249,0.04)_65%,transparent)]" />
        </div>
      )}

      <div
        ref={setAvatarLayer}
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-1000 ease-out data-[front=true]:z-20 ${ready ? '' : 'opacity-0'}`}
        // Narrow screens: the avatar belongs to the hero, so it fades out with it
        style={ready && !follow ? { opacity: 'calc(1 - var(--p))' } : undefined}
      >
        <Scene
          isMobile={isMobile}
          isTablet={isTablet}
          follow={follow}
          reducedMotion={reducedMotion}
          active={follow || heroVisible}
          onReady={handleReady}
        />
      </div>

      {!ready && (
        <div className="pointer-events-none fixed inset-x-0 top-[38%] z-0 flex justify-center md:inset-x-auto md:right-[22%] md:top-1/2">
          <span role="status" className="label animate-pulse">Loading 3D model</span>
        </div>
      )}
    </div>
  )
}
