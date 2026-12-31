import { Link } from './components/Link'
import { Meadow } from './components/Meadow'
import type { Photo } from './components/Meadow'
import { ProjectMark } from './components/ProjectMark'
import { Stalk } from './components/Stalk'
import { GitHubIcon } from './components/Icons'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { categories, featuredProjects, projects } from './content/projects'
import type { Category, Project } from './content/projects'
import { site } from './content/site'
import { quips } from './content/quips'

const projectHref = (project: Project) => `/projects/${project.slug}`
const Arrow = () => <span className="arrow" aria-hidden="true">→</span>

// A title and the stalk under it. When the title wraps, the stalk is as long as its last line (the
// one it sits under), not the longest; measured again whenever the title's box changes size.
function WorkName({ project }: { project: Project }) {
  const name = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const element = name.current
    const link = element?.querySelector('a')
    if (!element || !link) return
    const measure = () => {
      const range = document.createRange()
      range.selectNodeContents(link)
      const lines = range.getClientRects()
      const last = lines[lines.length - 1]
      const box = element.getBoundingClientRect()
      // Rects are in screen pixels, so undo any scaling around it (Home's intro zooms the page).
      const scale = box.width / element.offsetWidth || 1
      if (last) element.style.setProperty('--line', `${(last.right - box.left) / scale}px`)
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    return () => watch.disconnect()
  }, [])
  return <span ref={name} className="work-name"><Link href={projectHref(project)}>{project.title}</Link><Stalk className="work-stalk" /></span>
}

// An editorial list rather than cards: big titles, one line each, year and status to the side.
// On Home rows rise in as they scroll into view; on Projects they rise in as filters bring them back.
function WorkList({ items, heading: Heading, live = false }: { items: Project[]; heading: 'h2' | 'h3'; live?: boolean }) {
  return <ol className="work-list">
    {items.map((project, index) => <li
      key={project.slug}
      className={live ? 'work-item rises' : 'work-item'}
      data-reveal={live ? undefined : ''}
      style={live ? { '--i': index } as CSSProperties : undefined}
      data-cursor="view"
    >
      <Heading className="work-title">
        {/* The stalk grows under the title while the row is hovered or focused. */}
        <WorkName project={project} />
      </Heading>
      <p className="work-summary">{project.summary}</p>
      <p className="work-meta"><span>{project.year}</span> <span>{project.status}</span></p>
    </li>)}
  </ol>
}

function Home() {
  const others = projects.length - featuredProjects.length
  return <>
    <section className="hero" aria-labelledby="home-title">
      <div className="hero-media" data-cursor="scroll">
        <Meadow />
      </div>
      <div className="hero-copy" data-speed="-0.06">
        <p className="hello">Hello, I’m</p>
        <h1 id="home-title">Micah <span className="surname">VanEwyk</span></h1>
        <p className="alias">/ {site.alias}</p>
        <p className="lede">Technical support analyst and developer in Southwestern Ontario. I keep things running for the people I work with, and build software to make their work easier.</p>
        <Link className="cta" href="/about">About me <Arrow /></Link>
      </div>
    </section>

    <section className="featured" aria-labelledby="featured-title">
      <h2 id="featured-title" data-reveal>Recent projects</h2>
      <Stalk className="section-stalk" data-reveal />
      <WorkList items={featuredProjects} heading="h3" />
      <p className="more" data-reveal>{others} more in the <Link href="/projects">full list</Link>, and a few I haven’t written up yet.</p>
    </section>

    <section className="about-teaser" aria-labelledby="about-teaser-title">
      <h2 id="about-teaser-title" data-reveal>A little about me</h2>
      <div>
        <p className="statement" data-reveal>I’m an associate technical support analyst at Optum, part of UnitedHealth Group. Before that I looked after IT for a group of car dealerships. I live on a farm in Southwestern Ontario.</p>
        <Link className="cta" href="/about" data-reveal>More about me <Arrow /></Link>
      </div>
    </section>
  </>
}

// Closes the résumé menu on a click elsewhere or Escape, like any other dropdown.
function useDismiss() {
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (event: Event) => {
      const element = menu.current
      if (!element?.open) return
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !element.contains(event.target as Node)) element.open = false
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [])
  return menu
}

// The résumé in both formats, as a small dropdown (About and Contact).
function ResumeMenu() {
  const menu = useDismiss()
  return <details className="resume" ref={menu} data-reveal>
    <summary>My résumé <span className="caret" aria-hidden="true">▾</span></summary>
    <ul>
      <li><a href="/resume/Micah-VanEwyk-Resume.pdf" download>PDF <span>90 KB</span></a></li>
      <li><a href="/resume/Micah-VanEwyk-Resume.docx" download>Word <span>12 KB</span></a></li>
    </ul>
  </details>
}

// Micah and Jessie, shown one at a time when the About picture is hovered or tapped
// (public/media/personal, which is kept out of the repository). The first six are from the
// proposal, and the first photo of a visit is always one of them.
const engagement: Photo[] = [
  { src: '/media/personal/proposal.jpg', grow: 1.6, width: 1400, height: 1570, faces: [[0.44, 0.2], [0.56, 0.27]], face: 0.09, alt: 'Micah down on one knee asking Jessie to marry him, under a big umbrella beside a field' },
  { src: '/media/personal/ring.jpg', width: 1333, height: 2000, faces: [[0.48, 0.17], [0.65, 0.47]], face: 0.17, alt: 'Jessie showing her engagement ring beside Micah under an umbrella, both smiling' },
  { src: '/media/personal/laughing.jpg', frame: 0.9, grow: 1.2, width: 1206, height: 804, faces: [[0.31, 0.56], [0.62, 0.36]], face: 0.14, alt: 'Jessie laughing with her arms around Micah, her engagement ring on her hand' },
  { src: '/media/personal/look-up.jpg', width: 1333, height: 2000, faces: [[0.47, 0.3], [0.5, 0.48]], face: 0.18, alt: 'Jessie smiling up at Micah under an umbrella, holding her bouquet' },
  { src: '/media/personal/willow.jpg', width: 1333, height: 2000, faces: [[0.52, 0.2], [0.44, 0.42]], face: 0.15, alt: 'Micah standing behind Jessie under a willow, both smiling, her hand with the ring at her chest' },
  { src: '/media/personal/hands.jpg', width: 1335, height: 2000, faces: [[0.29, 0.42], [0.69, 0.32]], face: 0.12, alt: 'Jessie and Micah holding hands and laughing on the grass by a willow' },
]
const together: Photo[] = [
  ...engagement,
  { src: '/media/personal/doorway.jpg', grow: 1.65, frame: 1.3, width: 1204, height: 1400, faces: [[0.37, 0.43], [0.55, 0.24]], face: 0.09, alt: 'Micah and Jessie smiling in front of a wooden door in a stone wall' },
  { src: '/media/personal/selfie.jpg', grow: 1.2, width: 1500, height: 2000, faces: [[0.29, 0.6], [0.64, 0.3]], face: 0.15, alt: 'A selfie of Jessie and Micah under a grey sky, with autumn trees behind' },
  { src: '/media/personal/lift.jpg', width: 1333, height: 2000, faces: [[0.38, 0.35], [0.49, 0.3]], oval: { cx: 0.5, cy: 0.54, rx: 0.82, ry: 0.58, angle: 90 }, alt: 'Micah lifting Jessie off her feet under yellow autumn leaves' },
  { src: '/media/personal/oak.jpg', frame: 1.22, grow: 1.25, width: 1400, height: 1096, faces: [[0.28, 0.55], [0.53, 0.3]], face: 0.1, alt: 'Jessie and Micah smiling in front of a big oak tree in autumn' },
  { src: '/media/personal/hug.jpg', width: 1333, height: 2000, faces: [[0.51, 0.59], [0.53, 0.32]], face: 0.15, alt: 'Micah and Jessie hugging and laughing on a bright day' },
  { src: '/media/personal/look.jpg', frame: 1.1, width: 1400, height: 1166, faces: [[0.42, 0.33], [0.56, 0.6]], face: 0.12, alt: 'Micah holding Jessie’s face as she smiles up at him, by a field of tall grass' },
  { src: '/media/personal/forehead.jpg', frame: 1.15, grow: 1.25, width: 2000, height: 1333, faces: [[0.46, 0.4], [0.51, 0.64]], face: 0.12, alt: 'Micah and Jessie with their foreheads together, smiling, outside on a sunny day' },
  { src: '/media/personal/door-wide.jpg', frame: 1.15, grow: 1.35, width: 1400, height: 1380, faces: [[0.37, 0.41], [0.6, 0.2]], face: 0.09, alt: 'Jessie and Micah standing arm in arm at a wooden door' },
]

function About() {
  return <section className="split-page about">
    <div className="split-media" data-reveal>
      <Meadow still alternate={{ label: 'Show a photo of Micah and Jessie', photos: together, lead: engagement.length }} />
    </div>
    <div className="prose">
      <div className="title-row" data-reveal>
        <h1>About</h1>
        <ResumeMenu />
      </div>
      <p className="lede" data-reveal>I’m Micah, a technical support analyst and developer. I live on a farm in Southwestern Ontario.</p>
      <p data-reveal>In December 2026 I joined Optum, part of UnitedHealth Group, as an associate technical support analyst. I work remotely. The first few months are training and onboarding, with project work to follow.</p>
      <p data-reveal>Before that I was the IT specialist for five dealerships and a body shop, about 210 people. Day to day that meant logins, printers, VPN access and software, sorted in person, over Teams or on the phone, and working with our outside IT providers when something was bigger. I spent my last couple of months there on a VoIP phone network across all the dealerships, working with the company that supplied the phones, between the usual calls and the odd repair to an old printer. I stayed to see the phones through, and they were finished the day before I left. While I was there I also built <Link href="/projects/resolve">Resolve</Link>, a ticketing system, and <Link href="/projects/lotflow">LotFlow</Link>, an app for tracking vehicles from reconditioning to delivery. Neither is in use now, but both are written up here.</p>
      <p data-reveal>On my own time, I built <Link href="/projects/wellspring">the website</Link> for my mom’s counselling practice.</p>
      <p data-reveal>I finished my Bachelor of Information Technology at Carleton in 2025, in Information Resource Management, done jointly with Algonquin College. Along the way I did a co-op in IT support at Bluewater Health, and worked as an information management assistant at Agriculture and Agri-Food Canada, where I built the <Link href="/projects/server-cleanup">server cleanup tool</Link>.</p>
      <dl className="toolkit" data-reveal>
        <div><dt>Support</dt><dd>Windows and macOS, Microsoft 365 and Teams, VPN and network printers, VoIP phones, Cloudflare DNS, NAS setup, Cherwell</dd></div>
        <div><dt>Building</dt><dd>React and TypeScript, Python, Django, Express, SQLite, Git</dd></div>
      </dl>
      <p data-reveal>Outside of work I play a lot of Soulslikes (Elden Ring, Sekiro, Lies of P), mostly for the builds and the lore, and modded Minecraft. I like tinkering with computers, my Steam Deck and smart-home gear, and building or refinishing things around the house. Lately I’ve been customizing my Kobo e-reader with the font you’re now reading. <a href="https://github.com/nicoverbruggen/libron">Libron</a>!<a className="inline-icon" href="https://github.com/nicoverbruggen/libron" aria-label="Libron on GitHub" title="Libron on GitHub"><GitHubIcon /></a></p>
      <p data-reveal>My fiancée Jessie and I have been together for seven years. I proposed this fall, and she said yes! She’s in her final year of medical school and on track to become an anesthesiologist. <span className="photo-hint">That’s us in the picture: hover over it, or tap it, to see.</span></p>
      <Link className="cta" href="/projects" data-reveal>See the projects <Arrow /></Link>
    </div>
  </section>
}

const searchable = (project: Project) =>
  [project.title, project.summary, project.type, project.stack, project.role, project.year, project.status].join(' ').toLowerCase()

function Projects() {
  const [category, setCategory] = useState<Category | 'All'>('All')
  const [query, setQuery] = useState('')
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return projects.filter(project =>
      (category === 'All' || project.category === category) && words.every(word => searchable(project).includes(word)))
  }, [category, query])
  // Work that's no longer in use sits in its own section under the rest.
  const current = shown.filter(project => !project.archived)
  const archive = shown.filter(project => project.archived)

  return <>
    <header className="page-heading" data-reveal>
      <h1>Projects</h1>
      <p>Things I’ve built at work, on my own, and at university.</p>
    </header>
    <div className="project-tools" data-reveal>
      <div className="filters" role="group" aria-label="Show projects from">
        {(['All', ...categories] as const).map(name => <button
          key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}
        >
          {name} <span className="count">{name === 'All' ? projects.length : projects.filter(p => p.category === name).length}</span>
        </button>)}
      </div>
      <label className="search">
        <span className="visually-hidden">Search projects</span>
        <input type="search" placeholder="Search" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
    </div>
    <p className="visually-hidden" aria-live="polite">{shown.length} of {projects.length} projects shown</p>
    {current.length > 0 && <WorkList items={current} heading="h2" live />}
    {archive.length > 0 && <section className="archive" aria-labelledby="archive-title">
      <h2 id="archive-title">Archive</h2>
      <p>Things I built that aren’t in use anymore.</p>
      <WorkList items={archive} heading="h3" live />
    </section>}
    {shown.length === 0 && <p className="no-results">Nothing matches that. Try another word, or <button type="button" onClick={() => { setQuery(''); setCategory('All') }}>show everything</button>.</p>}
  </>
}

function ProjectPage({ project }: { project: Project }) {
  const next = projects[(projects.indexOf(project) + 1) % projects.length]
  return <article className="project-page">
    <header className="project-header" data-reveal>
      <div className="project-cover">
        {project.image
          ? <img src={project.image.src} alt={project.image.alt} width="1920" height="921" />
          : <ProjectMark project={project} size="large" />}
      </div>
      <div>
        <p className="crumb"><Link href="/projects">Projects</Link> / {project.status}</p>
        <h1>{project.title}</h1>
        <p className="summary">{project.summary}</p>
        <dl className="facts">
          <div><dt>Kind</dt><dd>{project.type}</dd></div>
          <div><dt>When</dt><dd>{project.year}</dd></div>
          <div><dt>Role</dt><dd>{project.role}</dd></div>
          <div><dt>Stack</dt><dd>{project.stack}</dd></div>
        </dl>
        {project.site && <a className="cta" href={project.site}>Visit {new URL(project.site).host} <Arrow /></a>}
        {project.repository && <a className="cta" href={project.repository}>Source on GitHub <Arrow /></a>}
      </div>
    </header>
    {project.sections.map(section => <section className="case-section" key={section.title} data-reveal>
      <h2>{section.title}</h2>
      <div className="prose">{section.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div>
    </section>)}
    <nav className="next-project" aria-label="More projects" data-reveal>
      <Link href="/projects">All projects</Link>
      <Link href={projectHref(next)}>Next: {next.title} <Arrow /></Link>
    </nav>
  </article>
}

function Contact() {
  const phone = import.meta.env.VITE_CONTACT_PHONE?.trim()
  return <section className="contact">
    <div>
      <h1 data-reveal>Contact</h1>
      <p className="lede" data-reveal>Want to work together, or have a question about something here? Send me an email.</p>
      <p className="contact-email" data-reveal><a href={`mailto:${site.email}`}>{site.email}</a></p>
      <ResumeMenu />
      <ul className="contact-other" data-reveal>
        <li><a href={site.linkedin}>LinkedIn</a></li>
        <li><a href={site.github}>GitHub</a></li>
        <li><a href={site.instagram}>Instagram</a></li>
        {phone && <li><a href={`tel:${phone.replace(/[^+\d]/g, '')}`}>{phone}</a></li>}
      </ul>
    </div>
  </section>
}

// A one-liner under the heading, like the comment a game prints when it crashes: picked once the
// page is running (the built page can't know which), and another on each click.
function Quip() {
  const [index, setIndex] = useState<number | null>(null)
  const pick = (current: number | null) => {
    const next = Math.floor(Math.random() * quips.length)
    return next === current ? (next + 1) % quips.length : next
  }
  const another = () => setIndex(pick)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setIndex(pick))
    return () => cancelAnimationFrame(frame)
  }, [])
  return <button type="button" className={`quip${index === null ? '' : ' is-in'}`} onClick={another} title="Another one">
    <span aria-hidden="true">// </span>{index === null ? '\u00a0' : quips[index]}
  </button>
}

function NotFound() {
  return <section className="not-found">
    <h1>Nothing here, yet.</h1>
    <Quip />
    <p>That page doesn’t exist. <Link href="/">Back to Sedes</Link>, or look through the <Link href="/projects">projects</Link>.</p>
  </section>
}

export function PageRoute({ path }: { path: string }) {
  if (path === '/') return <Home />
  if (path === '/about') return <About />
  if (path === '/projects') return <Projects />
  if (path === '/contact') return <Contact />
  const project = projects.find(item => path === projectHref(item))
  return project ? <ProjectPage project={project} /> : <NotFound />
}
