import { ArrowUpRight, BookOpen, ClipboardCheck, FileSearch, FolderHeart, ListChecks } from 'lucide-react'

const capabilities = [
  {
    icon: FileSearch,
    number: '01',
    title: 'Find relevant literature',
    description: 'Search PubMed and retrieve paper details around a gene, disease, pathway, or research question.',
    detail: 'PUBMED SEARCH',
    href: '/workspace#literature-search',
    action: 'Open literature search',
  },
  {
    icon: BookOpen,
    number: '02',
    title: 'Understand a paper',
    description: 'Use AI-assisted analysis to turn a scientific paper into a clearer, structured overview.',
    detail: 'PAPER ANALYSIS',
    href: '/workspace#literature-search',
    action: 'Find a paper to analyze',
  },
  {
    icon: ClipboardCheck,
    number: '03',
    title: 'Examine the evidence',
    description: 'Assess claims and supporting evidence instead of treating every statement as equally certain.',
    detail: 'EVIDENCE ANALYSIS',
    href: '/workspace#literature-search',
    action: 'Find a paper to assess',
  },
  {
    icon: ListChecks,
    number: '04',
    title: 'Plan the next step',
    description: 'Generate a structured research plan from the question and literature you are exploring.',
    detail: 'RESEARCH PLANS',
    href: '/workspace#workspace',
    action: 'Open research projects and plans',
  },
  {
    icon: FolderHeart,
    number: '05',
    title: 'Keep your work together',
    description: 'Save papers and organize research projects so you can return to useful work later.',
    detail: 'SAVED WORK',
    href: '/workspace#saved-papers',
    action: 'Open saved literature',
  },
]

function CapabilitiesSection() {
  return (
    <section id="workflow" className="bq-workflow px-4 py-14 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-[1200px]">
        <div className="bq-section-heading grid gap-5 border-t pt-5 md:grid-cols-[minmax(160px,220px)_1fr]">
          <div>
            <p className="bq-eyebrow">THE RESEARCH FLOW</p>
            <p className="bq-section-index mt-2">BIOQUERY / WORKSPACE</p>
          </div>
          <div className="max-w-[760px]">
            <h2 className="font-serif text-[clamp(2.5rem,5vw,4.5rem)] leading-[.98] tracking-[-.045em]">
              From a question
              <span className="bq-hero-accent block">to a clearer next step.</span>
            </h2>
            <p className="bq-section-copy mt-5 max-w-[620px] text-[15px] leading-7">
              A practical set of tools for finding, interpreting, and organizing scientific literature.
            </p>
          </div>
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {capabilities.map(({ icon: Icon, number, title, description, detail, href, action }, index) => (
            <a key={number} href={href} aria-label={`${action}: ${title}`} className="bq-capability-card group block rounded-2xl border p-5 sm:p-6 focus-visible:outline-offset-4" style={{ animationDelay: `${index * 45}ms` }}>
              <div className="flex items-center justify-between">
                <span className="bq-capability-icon inline-flex h-10 w-10 items-center justify-center rounded-xl"><Icon size={18} strokeWidth={1.7} /></span>
                <span className="bq-section-index">{number}</span>
              </div>
              <h3 className="mt-7 font-serif text-[24px] leading-tight tracking-[-.025em]">{title}</h3>
              <p className="bq-section-copy mt-3 min-h-[72px] text-[13px] leading-6">{description}</p>
              <div className="mt-5 flex items-center justify-between border-t pt-4">
                <span className="bq-eyebrow">{detail}</span>
                <ArrowUpRight size={15} className="bq-card-arrow transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </div>
            </a>
          ))}
        </div>

        <div className="bq-workflow-foot mt-8 flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <p className="max-w-[640px] text-[13px] leading-6">Keep discovery, analysis, and planning connected instead of rebuilding context every time you switch tools.</p>
          <a href="/workspace" className="bq-inline-link inline-flex min-h-11 shrink-0 items-center gap-2 text-[13px] font-semibold">Go to workspace <ArrowUpRight size={15} /></a>
        </div>
      </div>
    </section>
  )
}

export default CapabilitiesSection
