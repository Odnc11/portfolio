import { Navigation } from '@/components/Navigation'
import { Stage } from '@/components/Stage'
import { Hero } from '@/components/Hero'
import { About } from '@/components/About'
import { Experience } from '@/components/Experience'
import { Projects } from '@/components/Projects'
import { Skills } from '@/components/Skills'
import { Contact } from '@/components/Contact'

export default function Home() {
  return (
    <>
      <Navigation />
      <Stage />
      {/* Content sits above the fixed 3D stage */}
      <div className="relative z-10">
        <main id="main" tabIndex={-1} className="min-h-screen outline-none">
          <Hero />
          <About />
          <Experience />
          <Projects />
          <Skills />
        </main>
        <Contact />
      </div>
    </>
  )
}
