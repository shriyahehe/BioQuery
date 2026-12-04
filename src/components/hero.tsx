import { ArrowUpRight, BookOpen, Search, Sparkles } from 'lucide-react'

function Hero() {
  return (
    <section className="bq-hero-wrap px-4 pb-12 pt-5 sm:px-6 sm:pb-16 md:pt-7">
      <div className="bq-hero relative mx-auto max-w-[1200px] overflow-hidden rounded-[28px] border sm:rounded-[32px]">
        <div className="bq-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="bq-hero-art pointer-events-none absolute right-[-5%] top-[8%] hidden h-[540px] w-[48%] lg:block" aria-hidden="true">
          <svg viewBox="0 0 520 560" className="h-full w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g className="bq-molecule-lines" stroke="currentColor" strokeWidth="1.5">
              <path d="M260 82 145 174 208 300 365 268 405 405 280 482 112 414 78 270 145 174" />
              <path d="m260 82 145 72-40 114-157 32-96 144" opacity=".55" />
              <path d="m145 174 220 94M208 300l197 105M112 414l168 68" opacity=".5" />
            </g>
            {[[260,82],[145,174],[208,300],[365,268],[405,405],[280,482],[112,414],[78,270]].map(([cx,cy],i) => (
              <circle key={i} cx={cx} cy={cy} r={i % 2 ? 7 : 10} className="bq-molecule-node" style={{ animationDelay: `${i * 35}ms` }} />
            ))}
            <circle cx="260" cy="82" r="27" className="bq-molecule-halo" />
            <circle cx="405" cy="405" r="24" className="bq-molecule-halo" />
          </svg>
        </div>

        <div className="bq-hero-content relative z-10 flex min-h-[560px] flex-col justify-between px-6 py-10 sm:px-10 sm:py-14 md:min-h-[610px] md:px-14 md:py-16">
          <div className="max-w-[790px]">
            <div className="bq-reveal bq-reveal-1 mb-7 inline-flex items-center gap-2.5 rounded-full border px-4 py-2">
              <Sparkles size={13} aria-hidden="true" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.17em]">A focused workspace for biological research</span>
            </div>

            <h1 className="bq-reveal bq-reveal-2 max-w-[850px] font-serif text-[clamp(3.35rem,8vw,7rem)] leading-[.91] tracking-[-.055em]">
              Understand biology.
              <span className="bq-hero-accent block">Move research forward.</span>
            </h1>

            <p className="bq-reveal bq-reveal-3 mt-7 max-w-[610px] text-[15px] leading-7 sm:text-[17px] sm:leading-8">
              Search scientific literature, analyze papers, assess evidence, and turn research questions into structured plans, all in one workspace.
            </p>

            <div className="bq-reveal bq-reveal-4 mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#workflow" className="bq-primary-action inline-flex min-h-12 items-center justify-center gap-3 rounded-full px-6 text-[13px] font-semibold">
                Explore capabilities <ArrowUpRight size={16} aria-hidden="true" />
              </a>
              <a href="https://mail.google.com/mail/?view=cm&fs=1&to=shriya.bioquery%40gmail.com&su=BioQuery%20suggestion" target="_blank" rel="noopener noreferrer" className="bq-secondary-action inline-flex min-h-12 items-center justify-center gap-2 rounded-full border px-6 text-[13px] font-semibold">
                Send a suggestion
              </a>
            </div>
          </div>

          <div className="bq-reveal bq-reveal-4 mt-14 flex flex-wrap items-center gap-x-7 gap-y-3 border-t pt-5 text-[11px] font-medium">
            <span className="inline-flex items-center gap-2"><Search size={14} aria-hidden="true" /> PubMed literature search</span>
            <span className="inline-flex items-center gap-2"><BookOpen size={14} aria-hidden="true" /> AI paper analysis</span>
            <span className="inline-flex items-center gap-2"><Sparkles size={14} aria-hidden="true" /> Research planning</span>
          </div>
        </div>
      </div>
    </section>
  )
}

export default Hero
