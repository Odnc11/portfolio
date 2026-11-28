'use client'

import { useReveal } from '@/hooks/useScrollReveal'
import { ArrowUpRight, ChipList, SectionHeading, SpotlightCard } from './ui'

type Project = {
  title: string
  date: string
  summary: string
  tech: string[]
  /** Optional repository link; the card shows a GitHub button when set */
  github?: string
}

const projects: Project[] = [
  {
    title: 'CalendarMCP',
    date: 'Mar 2026',
    summary:
      'Built an MCP-based (Model Context Protocol) AI scheduling service that parses natural-language user requests into schema-validated, structured Google Calendar events.',
    tech: ['MCP', 'Python', 'LLMs', 'Google Calendar API', 'Structured JSON'],
  },
  {
    title: 'TrendScout',
    date: 'Mar 2026',
    summary:
      'Developed a CrewAI multi-agent assistant that automates web and social trend analysis and compiles findings into structured JSON market research reports.',
    tech: ['CrewAI', 'Python', 'Multi-Agent Systems', 'LLMs', 'Structured JSON'],
  },
  {
    title: 'LeadGenerator',
    date: 'Feb 2026',
    summary:
      'Built an AI-assisted lead generation system combining SerpApi and LLMs to enrich company profiles and discover relevant LinkedIn contacts.',
    tech: ['Python', 'SerpApi', 'LLMs', 'Prompt Engineering', 'REST APIs'],
  },
  {
    title: 'Translingo',
    date: 'Nov 2025',
    summary:
      'Developed a backend localization system powered by Google Sheets and MongoDB to automate and manage multi-language content workflows.',
    tech: ['MongoDB', 'Google Sheets API', 'Backend', 'Localization'],
  },
  {
    title: 'Patent Mapping',
    date: 'Sep 2025',
    summary:
      'Built an interactive web application that analyzes composite-material patents across EPO, USPTO, and TPO, identifies key application domains using biomimetic AI methods, and visualizes results on a world map.',
    tech: ['Web App', 'AI / Biomimetic Analysis', 'Data Visualization', 'Patent Analytics'],
  },
  {
    title: 'Event Management App',
    date: 'Nov 2024',
    summary:
      'Developed an Android mobile application to streamline event planning, scheduling, and management workflows for university clubs.',
    tech: ['Android', 'Mobile Development', 'Event Management'],
  },
]

export function Projects() {
  const headerRef = useReveal<HTMLDivElement>()
  const gridRef = useReveal<HTMLDivElement>({ stagger: 0.06 })

  return (
    <section id="projects" aria-labelledby="projects-title" className="section section-rule">
      <div className="page-container lane-pad">
        <div ref={headerRef}>
          <SectionHeading id="projects-title" size="section">What I&rsquo;ve Built</SectionHeading>
        </div>

        {/* Two per row, newest first: every card has a neighbour for the avatar to stand beside */}
        <div ref={gridRef} className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
          {projects.map((p, i) => (
            <ProjectEntry key={p.title} index={i + 1} {...p} />
          ))}
        </div>
      </div>
    </section>
  )
}

function ProjectEntry({ index, title, date, summary, tech, github }: Project & { index: number }) {
  return (
    <SpotlightCard as="article" aria-labelledby={`project-${index}`} className="flex flex-col p-6 sm:p-8">
      <p className="mb-4">
        <time className="badge">{date}</time>
      </p>

      <h3
        id={`project-${index}`}
        className="mb-4 font-display text-2xl font-bold tracking-tight text-chalk [text-wrap:balance] md:text-3xl"
      >
        {title}
      </h3>

      <p className="mb-8 max-w-[62ch] font-body text-base leading-relaxed text-fog md:text-lg md:font-light">
        {summary}
      </p>

      <div className="mt-auto border-t border-white/10 pt-6">
        <ChipList items={tech} label={`${title} technologies`} />
        {github && (
          <a href={github} target="_blank" rel="noopener noreferrer" className="btn-ghost mt-6">
            View on GitHub
            <ArrowUpRight />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
      </div>
    </SpotlightCard>
  )
}
