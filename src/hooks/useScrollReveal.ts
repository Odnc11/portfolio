'use client'

import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

interface RevealOptions {
  y?: number
  duration?: number
  /** Seconds between children. When set, the element's children animate instead of the element. */
  stagger?: number
  start?: string
}

/**
 * One-shot entrance on scroll. Content is server-rendered visible and only
 * hidden once JS has run, so nothing is lost without JS or with reduced motion.
 */
export function useReveal<T extends HTMLElement>({
  y = 16,
  duration = 0.5,
  stagger,
  start = 'top 85%',
}: RevealOptions = {}) {
  const ref = useRef<T>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const ctx = gsap.context(() => {
      const targets = stagger !== undefined ? Array.from(el.children) : el
      gsap.from(targets, {
        y,
        opacity: 0,
        duration,
        stagger,
        ease: 'power3.out',
        // Drop inline styles afterwards so CSS hover transforms still apply
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: el, start, once: true },
      })
    }, el)

    return () => ctx.revert()
  }, [y, duration, stagger, start])

  return ref
}
