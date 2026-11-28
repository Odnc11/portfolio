'use client'

import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ArrowDown } from './ui'

export function Hero() {
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const ctx = gsap.context(() => {
      gsap.from('[data-hero-line]', {
        y: 24,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: 'power3.out',
        delay: 0.1,
        clearProps: 'transform,opacity',
      })
    }, section)

    return () => ctx.revert()
  }, [])

  return (
    <section
      id="top"
      ref={sectionRef}
      aria-labelledby="hero-title"
      className="relative isolate flex min-h-[100svh] flex-col overflow-hidden"
    >
      {/* The avatar itself lives in <Stage>. This scrim keeps copy legible over it on small screens. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[62%] bg-gradient-to-t from-void from-[72%] to-transparent md:h-1/3 md:from-0% md:via-void/40"
      />

      <div className="page-container flex flex-1 flex-col justify-end pb-16 pt-28 md:justify-center md:pb-24 md:pt-32">
        <div className="max-w-xl lg:max-w-2xl">
          <p data-hero-line className="mb-6 inline-flex items-center gap-2.5 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 font-mono text-xs uppercase tracking-[0.06em] text-fog sm:tracking-[0.14em]">
            <span className="h-2 w-2 rounded-full bg-signal" aria-hidden="true" />
            Available for 2026 engineering roles
          </p>

          <h1 id="hero-title" className="mb-6 font-display text-hero font-extrabold text-chalk">
            <span data-hero-line className="block">TAMER</span>
            <span data-hero-line className="block text-fog">ODUNCU</span>
          </h1>

          <p data-hero-line className="mb-3 font-mono text-sm uppercase tracking-[0.14em] text-accent-soft md:text-base">
            Software Engineer
          </p>

          <p data-hero-line className="mb-10 max-w-md font-body text-base leading-relaxed text-fog md:text-lg">
            I build backend services in Java, C# and Python, and connect LLMs to real
            software through agent workflows, MCP tool use and schema-validated output.
          </p>

          <div data-hero-line className="flex flex-wrap items-center gap-3">
            <a href="#projects" className="btn-primary">
              See projects
              <ArrowDown />
            </a>
            <a href="#contact" className="btn-ghost">
              Get in touch
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
