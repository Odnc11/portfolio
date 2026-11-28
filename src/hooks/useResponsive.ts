'use client'

import { useState, useEffect } from 'react'
import { WIDE_MIN_WIDTH } from '@/components/3d/framing'

interface ResponsiveState {
  isMobile: boolean
  isTablet: boolean
  isDesktop: boolean
  /** Wide enough for the avatar's follow lane (Tailwind xl). */
  isWide: boolean
}

function measure(width: number): ResponsiveState {
  return {
    isMobile: width < 768,
    isTablet: width >= 768 && width < 1024,
    isDesktop: width >= 1024,
    isWide: width >= WIDE_MIN_WIDTH,
  }
}

export function useResponsive(): ResponsiveState {
  // Start from the server's assumption so hydration matches; the effect corrects it immediately
  const [state, setState] = useState<ResponsiveState>(() => measure(1440))

  useEffect(() => {
    let frame = 0
    const onResize = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const next = measure(window.innerWidth)
        setState((prev) =>
          prev.isMobile === next.isMobile && prev.isTablet === next.isTablet && prev.isWide === next.isWide
            ? prev
            : next
        )
      })
    }
    onResize()
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return state
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return reduced
}
