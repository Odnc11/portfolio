'use client'

import { useReveal } from '@/hooks/useScrollReveal'
import { SectionHeading, SpotlightCard } from './ui'

/*
 * An inventory, so every group uses the same quiet type; the cell widths carry the
 * emphasis.
 * Rows: Backend | AI, Databases | Frontend, then the long tooling list across the full width.
 */
const domains = [
  {
    name: 'Backend',
    items: ['Java', 'Spring Boot', 'C#', 'ASP.NET Core', 'Python', 'FastAPI', 'Flask', 'SQL', 'SOAP/XML', 'REST APIs'],
    span: 'md:col-span-2 lg:col-span-3',
  },
  {
    name: 'AI & Automation',
    items: ['OpenAI API', 'LLM Integration', 'Prompt Engineering', 'CrewAI', 'MCP', 'Multi-Agent Systems', 'NLP', 'n8n'],
    span: 'md:col-span-2 lg:col-span-3',
  },
  {
    name: 'Databases',
    items: ['PostgreSQL', 'PostGIS', 'MongoDB', 'MySQL', 'Elasticsearch', 'RabbitMQ'],
    span: 'lg:col-span-3',
  },
  {
    name: 'Frontend',
    items: ['Angular 14', 'TypeScript', 'RxJS', 'JavaScript', 'HTML', 'CSS'],
    span: 'lg:col-span-3',
  },
  {
    name: 'Infrastructure',
    items: [
      'Ansible', 'Jenkins', 'Gradle', 'Git', 'Bitbucket', 'Jasmine', 'SoapUI', 'npm', 'Node.js 16', 'Linux',
      'MobaXterm', 'PuTTY', 'Chrome DevTools', 'VS Code', 'ESLint', 'Jira', 'Confluence', 'Ribbon GenCom',
      'PROV', 'SESM', 'CWP', 'IMDB',
    ],
    span: 'md:col-span-2 lg:col-span-6',
  },
]

export function Skills() {
  const headerRef = useReveal<HTMLDivElement>()
  const gridRef = useReveal<HTMLUListElement>({ stagger: 0.05 })

  return (
    <section id="skills" aria-labelledby="skills-title" className="section section-rule bg-white/[0.015]">
      <div className="page-container lane-pad">
        <div ref={headerRef}>
          <SectionHeading id="skills-title" size="section">What I Work With</SectionHeading>
        </div>

        <ul ref={gridRef} className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-6">
          {domains.map((d) => (
            <SpotlightCard as="li" key={d.name} className={`flex flex-col p-6 md:p-8 ${d.span}`}>
              <h3 className="mb-5 font-display text-xl font-bold tracking-tight text-chalk md:mb-6 md:text-2xl">
                {d.name}
              </h3>
              <ul
                aria-label={`${d.name} tools`}
                className="mt-auto flex flex-wrap gap-x-5 gap-y-2 font-mono text-sm text-fog"
              >
                {d.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </SpotlightCard>
          ))}
        </ul>
      </div>
    </section>
  )
}
