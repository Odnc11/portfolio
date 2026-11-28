'use client'

import { useReveal } from '@/hooks/useScrollReveal'
import { ChipList, RichText, SectionHeading, SpotlightCard } from './ui'

// Text in `backticks` renders as code (see RichText)
const experiences = [
  {
    period: 'Jul – Sep 2026',
    role: 'Design Solutions Support Engineer',
    company: 'Orion Innovation',
    context: 'Multimedia Design & Support Solutions | Ribbon Telecom — PROV / SESM / CWP',
    highlights: [
      'Diagnosed production telecom issues via SSH/telnet SESM trace sessions (`Ribbon GenCom` test calls) and in-memory database (`IMDB`) dumps, fixing root-cause email notification sync defects across Java user-profile and DCN update handlers.',
      'Resolved Angular 14 / RxJS subdomain-to-root-domain resolution bugs (`switchMap` + `catchError` fallback) and standardized UTC timestamp formatting with Jasmine unit tests.',
      'Fixed Java SOAP nil-value persistence (`"*"` to `null` in telephony route DOs, verified via SoapUI) and backported fixes across release branches via Git cherry-pick.',
      'Refactored Ansible YAML deployment/migration playbooks to conditionally exclude VMware MAS VMs and guard undefined `ne_dir_name` variables on FPM nodes.',
      'Delivered 5 merged PRs across 3 repositories and authored technical documentation covering PROV/SESM workflows and email notification architecture.',
    ],
    stack: [
      'Java', 'Angular 14', 'TypeScript', 'RxJS', 'Ansible', 'Jasmine', 'SOAP/XML', 'SoapUI',
      'Jenkins', 'Gradle', 'Git', 'Bitbucket', 'PROV / SESM / CWP', 'IMDB',
    ],
  },
  {
    period: 'Feb – May 2026',
    role: 'AI Engineer Intern',
    company: 'Kuika',
    highlights: [
      'Developed backend RESTful APIs using C# / ASP.NET Core 8.0 and Python (FastAPI / Flask) for AI-powered application workflows.',
      'Integrated OpenAI GPT-4 / GPT-4.1 models with structured JSON outputs, DTOs/Pydantic validation schemas, timeout handling, and anti-hallucination fallback strategies.',
      'Built multi-agent orchestration pipelines using CrewAI and implemented external tool integrations via Model Context Protocol (MCP).',
      'Connected external services including SerpApi, Serper API, and Google Calendar API, and authored technical documentation for agent systems and custom actions.',
    ],
    stack: [
      'C#', 'ASP.NET Core 8.0', 'Python', 'FastAPI', 'Flask', 'OpenAI GPT-4/4.1', 'CrewAI', 'MCP',
      'Prompt Engineering', 'SerpApi', 'Google Calendar API',
    ],
  },
  {
    period: 'Oct – Dec 2025',
    role: 'Software Engineer Intern',
    company: 'Geovision Group',
    highlights: [
      'Developed backend services using Java and Spring Boot for large-scale, data-driven GIS applications in an R&D environment.',
      'Modeled, queried, and managed transactional spatial and document data using PostgreSQL/PostGIS and MongoDB.',
      'Integrated Elasticsearch for high-volume dataset indexing, filtering, and fast search operations.',
      'Built automated database/workflow pipelines with n8n, applied RabbitMQ for asynchronous messaging, and contributed to Python NLP similarity-score and data-validation AI modules.',
    ],
    stack: ['Java', 'Spring Boot', 'PostgreSQL', 'PostGIS', 'MongoDB', 'Elasticsearch', 'RabbitMQ', 'n8n', 'Python', 'NLP'],
  },
]

type ExperienceItem = (typeof experiences)[number] & { context?: string }

/*
 * Bento: the most recent and most detailed role spans the full row (bullets left,
 * stack right); the two earlier roles share the row below, so the avatar can stand
 * between them.
 */
const spans = ['lg:col-span-12', 'lg:col-span-6', 'lg:col-span-6']

export function Experience() {
  const headerRef = useReveal<HTMLDivElement>()
  const gridRef = useReveal<HTMLOListElement>({ stagger: 0.08 })

  return (
    <section id="experience" aria-labelledby="experience-title" className="section section-rule bg-white/[0.015]">
      <div className="page-container lane-pad">
        <div ref={headerRef}>
          <SectionHeading id="experience-title" size="section">Where I&rsquo;ve Worked</SectionHeading>
        </div>

        <ol ref={gridRef} className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-12">
          {experiences.map((exp, i) => (
            <ExperienceEntry key={exp.company} className={spans[i]} featured={i === 0} {...exp} />
          ))}
        </ol>
      </div>
    </section>
  )
}

function ExperienceEntry({
  period,
  role,
  company,
  context,
  highlights,
  stack,
  className,
  featured,
}: ExperienceItem & { className: string; featured: boolean }) {
  return (
    <SpotlightCard
      as="li"
      className={`flex flex-col p-6 md:p-8 ${featured ? 'lg:grid lg:grid-cols-12 lg:gap-12 lg:p-10' : ''} ${className}`}
    >
      <div className={`flex flex-col ${featured ? 'lg:col-span-8' : 'flex-1'}`}>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="badge">{period}</p>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-steel">{role}</p>
        </div>

        <h3 className={`font-display text-2xl font-bold tracking-tight text-chalk md:text-3xl ${context ? 'mb-2' : 'mb-6'}`}>
          {company}
        </h3>
        {context && <p className="mb-6 font-mono text-xs leading-relaxed text-steel">{context}</p>}

        <ul className="mb-8 space-y-3 lg:mb-0">
          {highlights.map((h) => (
            <li key={h} className="flex gap-4 font-body text-base leading-relaxed text-fog">
              <span aria-hidden="true" className="mt-[0.7em] h-px w-3 shrink-0 bg-accent/60" />
              <span className="max-w-[68ch]">
                <RichText text={h} />
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div
        className={
          featured
            ? 'border-t border-white/10 pt-6 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0'
            : 'mt-auto border-t border-white/10 pt-6 lg:mt-8'
        }
      >
        {featured && <p className="label mb-4">Stack</p>}
        <ChipList items={stack} label={`${company} stack`} />
      </div>
    </SpotlightCard>
  )
}
