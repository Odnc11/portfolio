'use client'

import { useReveal } from '@/hooks/useScrollReveal'
import { ChipList, SectionHeading } from './ui'

const pillars = [
  {
    title: 'Backend Engineering',
    desc: 'Building backend services in Java, Spring Boot, C#, and Python. Designing APIs, integrating SOAP/XML systems with REST architectures, and working on enterprise telecom infrastructure.',
    tags: ['Enterprise Architecture', 'API Design', 'System Resilience'],
  },
  {
    title: 'AI & Multi-Agent Systems',
    desc: 'Developing agentic workflows using OpenAI GPT models, Model Context Protocol (MCP), and CrewAI. Connecting LLMs to real-world software tools with structured JSON contracts.',
    tags: ['LLM Orchestration', 'Tool Use & MCP', 'Agent Workflows'],
  },
  {
    title: 'Automation & Infrastructure',
    desc: 'Automating configuration management and CI/CD pipelines using Ansible, Jenkins, and Linux tooling. Ensuring code flows reliably from development to production.',
    tags: ['Ansible', 'CI/CD Pipelines', 'Linux Systems'],
  },
]

export function About() {
  const headerRef = useReveal<HTMLDivElement>()
  const pillarsRef = useReveal<HTMLUListElement>({ stagger: 0.06 })

  return (
    <section id="about" aria-labelledby="about-title" className="section section-rule">
      <div className="page-container lane-pad">
        <div ref={headerRef}>
          <SectionHeading
            id="about-title"
            aside={
              <>
                Software Engineering graduate with honors from Bahçeşehir University.
                Working at the convergence of enterprise backend infrastructure, applied
                artificial intelligence, and agentic workflows.
              </>
            }
          >
            A Human Behind the Systems.
          </SectionHeading>
        </div>

        <ul ref={pillarsRef} className="grid grid-cols-1 md:grid-cols-3">
          {pillars.map((p, i) => (
            // Plain list items, not SpotlightCards: hovering here highlights the item only
            // and never calls the avatar over
            <li
              key={p.title}
              className={`group relative flex flex-col justify-between gap-8 border-t border-white/10 py-8 md:py-10 ${
                i > 0 ? 'md:border-l md:border-l-white/10 md:pl-8 lg:pl-10' : ''
              } ${i < pillars.length - 1 ? 'md:pr-8 lg:pr-10' : ''}`}
            >
              <span
                aria-hidden="true"
                className="absolute -top-px left-0 right-0 h-px origin-left scale-x-0 bg-accent transition-transform duration-500 ease-out group-hover:scale-x-100"
              />
              <div>
                <span className="mb-4 block font-mono text-xs tabular-nums text-steel transition-colors duration-300 group-hover:text-accent-soft" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className="mb-3 font-display text-xl font-bold text-chalk md:text-2xl">
                  {p.title}
                </h3>
                <p className="max-w-[60ch] font-body text-base leading-relaxed text-silver">
                  {p.desc}
                </p>
              </div>
              <ChipList items={p.tags} label={`${p.title} focus areas`} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
