'use client'

import { useEffect, useRef, useState } from 'react'
import { useReveal } from '@/hooks/useScrollReveal'
import { clearFocus, focusElement, keepFocus } from '@/lib/sceneState'
import { ArrowUpRight, CheckIcon, CopyIcon } from './ui'

const EMAIL = 'tamer.odnc@gmail.com'

const links = [
  { label: 'GitHub', href: 'https://github.com/Odnc11' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/tamer-oduncu-3473452a0/' },
]

export function Contact() {
  const ref = useReveal<HTMLDivElement>()
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle')
  const resetTimer = useRef<ReturnType<typeof setTimeout>>()

  useEffect(() => () => clearTimeout(resetTimer.current), [])

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL)
      setCopied('copied')
    } catch {
      setCopied('failed')
    }
    clearTimeout(resetTimer.current)
    resetTimer.current = setTimeout(() => setCopied('idle'), 2500)
  }

  return (
    <footer id="contact" aria-labelledby="contact-title" className="section section-rule">
      <div className="page-container lane-pad">
        <div ref={ref} className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <h2
              id="contact-title"
              className="mb-6 font-display text-section font-extrabold text-chalk"
            >
              Let&rsquo;s connect.
            </h2>
            <p className="max-w-lg font-body text-lg font-light leading-relaxed text-fog">
              Open to engineering roles, collaborations, and conversations
              about backend systems, AI, and creative technology.
            </p>
          </div>

          {/* Hovering the contact block makes the avatar wave */}
          <div
            className="flex flex-col justify-end gap-8 lg:col-span-5"
            onPointerEnter={(e) => e.pointerType !== 'touch' && focusElement(e.currentTarget, 'wave')}
            onPointerMove={(e) => e.pointerType !== 'touch' && keepFocus(e.currentTarget, 'wave')}
            onPointerLeave={() => clearFocus()}
          >
            <div>
              <p className="label mb-3">Email</p>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={`mailto:${EMAIL}`}
                  className="text-link break-all font-display text-2xl font-bold text-chalk md:text-3xl"
                >
                  {EMAIL}
                </a>
                <button
                  type="button"
                  onClick={copyEmail}
                  aria-label="Copy email address"
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded border border-white/10 bg-white/[0.03] text-fog transition-colors duration-200 hover:border-accent/50 hover:bg-accent/10 hover:text-chalk"
                >
                  {copied === 'copied' ? <span className="text-signal"><CheckIcon /></span> : <CopyIcon />}
                </button>
                <span role="status" className="font-mono text-xs text-steel">
                  {copied === 'copied' && 'Copied'}
                  {copied === 'failed' && 'Copy failed. Select the address instead.'}
                </span>
              </div>
            </div>

            <ul className="flex flex-wrap gap-3">
              {links.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-ghost"
                  >
                    {link.label}
                    <ArrowUpRight />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-20 flex flex-col justify-between gap-3 border-t border-white/10 pt-8 font-mono text-xs text-steel sm:flex-row sm:items-center md:mt-28">
          <p>&copy; 2026 Tamer Oduncu</p>
          <p>Built with Next.js, Three.js &amp; Tailwind</p>
        </div>
      </div>
    </footer>
  )
}
