import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      // Deep navy neutrals. Text tokens (steel and lighter) all clear 4.5:1 on void/ash/surface.
      // smoke is for borders and dividers only — never text.
      colors: {
        void: '#090d16',
        ash: '#0b1120',
        surface: '#111a2c',
        charcoal: '#151f33',
        smoke: '#1e293d',
        steel: '#8b97ab',
        silver: '#a9b4c6',
        fog: '#cbd5e1',
        bone: '#e2e8f0',
        chalk: '#f1f5f9',
        /*
         * One accent, two roles (contrast measured on the card surface #131b2c):
         *  accent       fills: primary button, active nav bar, hover edges   (void text on it 6.5:1)
         *  accent-soft  accent text: date badges, indexes, active labels    (8.6:1)
         * Tints and lines are opacity steps of `accent` (accent/10, accent/35).
         * Other hues have one job each: focus (keyboard ring) and signal ("available").
         */
        accent: {
          DEFAULT: '#818cf8',
          soft: '#a5b4fc',
        },
        focus: '#67e8f9',
        signal: '#4ade80',
      },
      fontFamily: {
        display: ['var(--font-syne)', 'system-ui', 'sans-serif'],
        body: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains)', 'monospace'],
      },
      fontSize: {
        hero: ['clamp(3rem, 7vw, 7rem)', { lineHeight: '0.92', letterSpacing: '-0.035em' }],
        // Statement headings bookend the page (About, Contact); content sections use `heading`
        section: ['clamp(2.25rem, 4.5vw, 4rem)', { lineHeight: '1.02', letterSpacing: '-0.025em' }],
        heading: ['clamp(1.875rem, 3.2vw, 2.75rem)', { lineHeight: '1.08', letterSpacing: '-0.02em' }],
      },
      // Radius scale: 4px for controls and chips, 8px for panels and cards. Pills only for status badges.
      borderRadius: {
        DEFAULT: '4px',
        lg: '8px',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
}
export default config
