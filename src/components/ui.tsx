'use client'

import { useRef, type ReactNode, type PointerEvent } from 'react'
import { clearFocus, focusElement, keepFocus } from '@/lib/sceneState'

/**
 * Card whose hairline lights up under the cursor (see .spotlight-card in globals.css). Pointer position is written to CSS variables, so moving the
 * cursor never re-renders React. Hovering also tells the 3D avatar to come and
 * present the card; it may slide neighbouring cards aside to stand between them
 * (lib/cardRoom.ts), which is why leaving passes the pointer position along.
 */
export function SpotlightCard({
  as: Tag = 'div',
  className = '',
  children,
  ...rest
}: {
  as?: 'div' | 'li' | 'article'
  className?: string
  children: ReactNode
} & Record<`aria-${string}`, string>) {
  const ref = useRef<HTMLElement>(null)

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const el = ref.current
    if (!el || e.pointerType === 'touch') return
    keepFocus(el)
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    el.style.setProperty('--my', `${e.clientY - rect.top}px`)
  }

  return (
    <Tag
      // Polymorphic tag: all three element types accept the same props
      ref={ref as never}
      onPointerMove={onPointerMove}
      onPointerEnter={(e) => e.pointerType !== 'touch' && focusElement(e.currentTarget)}
      onPointerLeave={(e) => clearFocus(e.clientX, e.clientY)}
      className={`spotlight-card ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  )
}

/**
 * Shared section heading. Two scales set the page's rhythm: `statement` for the
 * sections that open and close the story (About, Contact), `section` for the content
 * sections in between (Experience, Projects, Skills), so three card sections in a row
 * don't each open with the same oversized headline.
 */
export function SectionHeading({
  id,
  children,
  aside,
  size = 'statement',
}: {
  id: string
  children: ReactNode
  aside?: ReactNode
  size?: 'statement' | 'section'
}) {
  const statement = size === 'statement'
  return (
    <div
      className={`grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-12 ${
        statement ? 'mb-12 md:mb-16 lg:mb-20' : 'mb-8 md:mb-10 lg:mb-12'
      }`}
    >
      <h2
        id={id}
        className={`font-display text-chalk [text-wrap:balance] lg:col-span-7 ${
          statement ? 'text-section font-extrabold' : 'text-heading font-bold'
        }`}
      >
        {children}
      </h2>
      {aside && (
        <div className="flex items-end lg:col-span-5">
          <p className="max-w-[34rem] font-body text-lg font-light leading-relaxed text-fog md:text-xl">
            {aside}
          </p>
        </div>
      )}
    </div>
  )
}

/** Plain text where `backticked` spans render as inline code (identifiers, tool names). */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split('`').map((part, i) =>
        i % 2 ? (
          <code key={i} className="rounded bg-white/[0.06] px-1 py-px font-mono text-[0.85em] text-silver">
            {part}
          </code>
        ) : (
          part
        )
      )}
    </>
  )
}

export function ChipList({ items, label }: { items: string[]; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item} className="chip">
          {item}
        </li>
      ))}
    </ul>
  )
}

const iconProps = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export function ArrowUpRight() {
  return (
    <svg {...iconProps} data-icon="arrow-up-right">
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  )
}

export function ArrowDown() {
  return (
    <svg {...iconProps} data-icon="arrow-down">
      <path d="M12 5v14M6 13l6 6 6-6" />
    </svg>
  )
}

export function CopyIcon() {
  return (
    <svg {...iconProps}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h8" />
    </svg>
  )
}

export function CheckIcon() {
  return (
    <svg {...iconProps}>
      <path d="m5 12 5 5L20 7" />
    </svg>
  )
}
