import type { Metadata, Viewport } from 'next'
import { Syne, Inter, JetBrains_Mono } from 'next/font/google'
import './globals.css'

const syne = Syne({
  subsets: ['latin'],
  variable: '--font-syne',
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Tamer Oduncu — Software Engineer',
  description: 'Software Engineer building backend systems, AI integrations, and agentic workflows. Java, Spring Boot, Python, C#, OpenAI, CrewAI, MCP.',
  keywords: ['Software Engineer', 'Backend Developer', 'AI Engineer', 'Java', 'Python', 'Spring Boot', 'OpenAI', 'MCP', 'CrewAI'],
  authors: [{ name: 'Tamer Oduncu' }],
  openGraph: {
    title: 'Tamer Oduncu — Software Engineer',
    description: 'Backend engineering, AI systems, and agentic workflows.',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary',
    title: 'Tamer Oduncu — Software Engineer',
    description: 'Backend engineering, AI systems, and agentic workflows.',
  },
  robots: {
    index: true,
    follow: true,
  },
}

export const viewport: Viewport = {
  themeColor: '#080808',
  colorScheme: 'dark',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${syne.variable} ${inter.variable} ${jetbrains.variable}`}>
      <body className="bg-void font-body text-chalk antialiased">
        <div aria-hidden="true" className="atmosphere" />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded focus:bg-chalk focus:px-4 focus:py-3 focus:font-mono focus:text-xs focus:uppercase focus:tracking-[0.14em] focus:text-void"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  )
}
