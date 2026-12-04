function FeatureStory() {
  return (
    <section
      id="features"
      className="relative overflow-hidden bg-[#f5f7f0] px-6 py-24 md:px-10 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">

        {/* Research-paper style heading */}
        <div className="mb-16 grid gap-8 border-t border-[#cfdacb] pt-5 md:grid-cols-[180px_1fr]">

          <div>
            <p className="paper-label">
              FIG. 01
            </p>

            <p className="mt-3 paper-number">
              BIOQUERY / 2026
            </p>
          </div>

          <div className="max-w-[820px]">
            <p className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#6c856e]">
              Everything in one place
            </p>

            <h2 className="font-serif text-[52px] leading-[0.94] tracking-[-0.045em] text-[#17301c] md:text-[76px]">
              Research without
              <br />
              <span className="text-[#6d916f]">
                the friction.
              </span>
            </h2>

            <p className="mt-8 max-w-[700px] text-[17px] leading-8 text-[#526358] md:text-[19px]">
              BioQuery brings the pieces of biological research together so
              you can move from finding information to understanding it faster.
            </p>
          </div>
        </div>

        {/* Main research figure */}
        <div className="grid overflow-hidden rounded-[28px] border border-[#cfdacb] bg-[#eef3e9] md:grid-cols-[1.05fr_0.95fr]">

          {/* Left: visual */}
          <div className="relative min-h-[460px] overflow-hidden border-b border-[#cfdacb] bg-[#e7efe3] md:border-b-0 md:border-r">

            {/* Grid / paper markings */}
            <div className="absolute inset-0 opacity-40">
              <div
                className="absolute inset-0"
                style={{
                  backgroundImage:
                    'linear-gradient(#b7c9b4 1px, transparent 1px), linear-gradient(90deg, #b7c9b4 1px, transparent 1px)',
                  backgroundSize: '44px 44px',
                  opacity: 0.22,
                }}
              />
            </div>

            {/* Decorative biological figure */}
            <div className="absolute left-[12%] top-[18%] h-[260px] w-[260px] rounded-full border border-[#9db69a] opacity-60" />

            <div className="absolute left-[25%] top-[30%] h-[210px] w-[210px] rounded-full border border-[#b6cbb3] opacity-70" />

            <div className="absolute left-[18%] top-[45%] h-px w-[64%] rotate-[18deg] bg-[#8da98a]" />

            <div className="absolute left-[15%] top-[58%] h-px w-[70%] -rotate-[12deg] bg-[#9bb49a]" />

            <div className="absolute left-[25%] top-[71%] h-px w-[55%] rotate-[8deg] bg-[#91ad8e]" />

            {/* Figure nodes */}
            <span className="absolute left-[20%] top-[27%] h-4 w-4 rounded-full bg-[#7e9f7b]" />
            <span className="absolute right-[18%] top-[37%] h-5 w-5 rounded-full bg-[#88a984]" />
            <span className="absolute left-[37%] top-[67%] h-4 w-4 rounded-full bg-[#a8c0a4]" />
            <span className="absolute right-[28%] bottom-[16%] h-5 w-5 rounded-full bg-[#7d9e79]" />

            {/* Figure label */}
            <div className="absolute bottom-7 left-7">
              <p className="paper-label">
                FIG. 01A
              </p>

              <p className="mt-2 text-[12px] text-[#647866]">
                Biological information map
              </p>
            </div>

            {/* Small vertical annotation */}
            <div className="absolute right-6 top-7 hidden md:block">
              <p className="rotate-90 origin-top-right text-[9px] uppercase tracking-[0.2em] text-[#799077]">
                INFORMATION / RELATIONSHIPS / CONTEXT
              </p>
            </div>
          </div>

          {/* Right: research content */}
          <div className="bg-[#f7f8f3] p-8 md:p-12">

            <div className="mb-12 flex items-center justify-between border-b border-[#d3ddd0] pb-4">
              <span className="paper-label">
                Observation
              </span>

              <span className="paper-number">
                01 / 03
              </span>
            </div>

            <h3 className="font-serif text-[38px] leading-[1.02] tracking-[-0.035em] text-[#17301c] md:text-[48px]">
              From scattered
              <br />
              information
              <br />
              <span className="text-[#6d916f]">
                to context.
              </span>
            </h3>

            <p className="mt-8 text-[15px] leading-7 text-[#5d6d60]">
              Biological research rarely lives in one place. Papers,
              sequences, datasets, protein information and supporting
              literature are often separated across different tools and
              databases.
            </p>

            <p className="mt-5 text-[15px] leading-7 text-[#5d6d60]">
              BioQuery is designed to bring those pieces together so that
              researchers can spend less time switching between sources and
              more time understanding what the information means.
            </p>

            {/* Research note */}
            <div className="mt-10 border-l-2 border-[#8daa87] pl-5">
              <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#668066]">
                Research note
              </p>

              <p className="mt-2 text-[13px] leading-6 text-[#667568]">
                Discovery becomes more useful when information is connected
                rather than simply collected.
              </p>
            </div>

          </div>
        </div>

        {/* Bottom metadata */}
        <div className="mt-5 grid gap-4 border-b border-[#cfdacb] pb-5 text-[11px] uppercase tracking-[0.16em] text-[#738473] md:grid-cols-3">

          <div>
            <span className="text-[#a0afa0]">Subject</span>
            <span className="ml-3 text-[#5d705f]">
              Biological research
            </span>
          </div>

          <div>
            <span className="text-[#a0afa0]">Focus</span>
            <span className="ml-3 text-[#5d705f]">
              Discovery & analysis
            </span>
          </div>

          <div className="md:text-right">
            <span className="text-[#a0afa0]">Status</span>
            <span className="ml-3 text-[#5d705f]">
              In development
            </span>
          </div>

        </div>

      </div>
    </section>
  )
}

export default FeatureStory