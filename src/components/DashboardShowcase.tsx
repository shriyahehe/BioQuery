function DashboardShowcase() {
  const results = [
    {
      type: 'Literature / 001',
      title: 'BRCA1-associated pathways in DNA damage response',
      meta: '2026',
      description:
        'A structured overview of molecular pathways associated with BRCA1 and their role in cellular response to DNA damage.',
      tags: ['BRCA1', 'DNA repair', 'Pathways'],
    },
    {
      type: 'Protein / 002',
      title: 'Structural characteristics of BRCA1 proteins',
      meta: 'P38398',
      description:
        'Protein-level information connected to sequence, structure, function and biological annotation.',
      tags: ['Structure', 'Function', 'Annotation'],
    },
    {
      type: 'Dataset / 003',
      title: 'Gene expression and cellular response',
      meta: '4.8k',
      description:
        'Experimental datasets and related observations grouped around a shared biological question.',
      tags: ['Expression', 'Cells', 'Response'],
    },
  ]

  return (
    <section
      id="workspace"
      className="bg-[#f5f7f0] px-5 py-24 md:px-8 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">

        {/* SECTION INTRO */}
        <div className="grid gap-8 border-t border-[#ccd8ca] pt-5 md:grid-cols-[180px_1fr]">

          <div>
            <p className="paper-label">
              FIG. 02
            </p>

            <p className="mt-3 paper-number">
              WORKSPACE / 01
            </p>
          </div>

          <div className="max-w-[850px]">

            <p className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#6c856e]">
              The research workspace
            </p>

            <h2 className="font-serif text-[52px] leading-[0.96] tracking-[-0.045em] text-[#17301c] md:text-[76px]">
              One place to
              <br />
              <span className="text-[#6d916f]">
                investigate.
              </span>
            </h2>

            <p className="mt-8 max-w-[720px] text-[17px] leading-8 text-[#526358] md:text-[19px]">
              Search across biological information, inspect what you find,
              and follow connections without losing the thread of your work.
            </p>

          </div>
        </div>

        {/* WORKSPACE FIGURE */}
        <div className="mt-16 overflow-hidden border border-[#cbd8c8] bg-[#edf2e9]">

          {/* FIGURE HEADER */}
          <header className="flex flex-col justify-between gap-4 border-b border-[#cbd8c8] bg-[#f8f9f5] px-6 py-5 md:flex-row md:items-center md:px-8">

            <div className="flex items-center gap-4">

              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#b9cbb7] text-[10px] font-medium text-[#617562]">
                02
              </span>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#536856]">
                  BioQuery workspace
                </p>

                <p className="mt-1 text-[11px] text-[#879487]">
                  Literature · Genes · Proteins · Datasets
                </p>
              </div>

            </div>

            <p className="paper-number">
              FIG. 02A / WORKING INTERFACE
            </p>

          </header>

          {/* WORKSPACE */}
          <div className="grid md:grid-cols-[220px_1fr]">

            {/* SIDEBAR */}
            <aside className="border-b border-[#cbd8c8] bg-[#e7eee4] p-5 md:border-b-0 md:border-r">

              <div>

                <p className="paper-label">
                  Collections
                </p>

                <div className="mt-4 space-y-1">

                  <div className="flex items-center justify-between border border-[#bdcfbb] bg-[#f5f7f0] px-3 py-3">
                    <span className="text-[12px] font-medium text-[#304a35]">
                      Cancer biology
                    </span>

                    <span className="text-[10px] text-[#829280]">
                      18
                    </span>
                  </div>

                  <div className="px-3 py-3 text-[12px] text-[#667767]">
                    Protein structures
                  </div>

                  <div className="px-3 py-3 text-[12px] text-[#667767]">
                    Gene expression
                  </div>

                  <div className="px-3 py-3 text-[12px] text-[#667767]">
                    Recent papers
                  </div>

                </div>

              </div>

              <div className="mt-8 border-t border-[#c4d1c2] pt-6">

                <p className="paper-label">
                  Saved
                </p>

                <div className="mt-4 space-y-3">

                  <p className="text-[12px] text-[#667767]">
                    BRCA1 pathways
                  </p>

                  <p className="text-[12px] text-[#667767]">
                    TP53 variants
                  </p>

                  <p className="text-[12px] text-[#667767]">
                    DNA repair
                  </p>

                </div>

              </div>

              {/* SIDEBAR NOTE */}
              <div className="mt-10 border-t border-[#c4d1c2] pt-5">

                <p className="paper-label">
                  Method
                </p>

                <p className="mt-3 text-[11px] leading-5 text-[#778678]">
                  Information is grouped by biological context rather than
                  isolated search results.
                </p>

              </div>

            </aside>

            {/* MAIN AREA */}
            <main className="bg-[#f8f9f5]">

              {/* SEARCH */}
              <div className="border-b border-[#d4ded1] p-5 md:p-7">

                <div className="flex items-center gap-3 border border-[#c4d3c1] bg-[#f5f7f0] px-4 py-3">

                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    className="text-[#748674]"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-4-4" />
                  </svg>

                  <span className="text-[13px] text-[#526358]">
                    Search biological literature...
                  </span>

                  <span className="ml-auto hidden border border-[#d0dbce] px-2 py-1 text-[9px] uppercase tracking-[0.1em] text-[#849184] md:block">
                    ⌘ K
                  </span>

                </div>

              </div>

              {/* RESULTS + CONTEXT */}
              <div className="grid lg:grid-cols-[1fr_280px]">

                {/* RESULTS */}
                <div className="divide-y divide-[#d4ded1]">

                  {results.map((result) => (
                    <article
                      key={result.type}
                      className="p-6 transition-colors duration-200 hover:bg-[#f1f4ee] md:p-8"
                    >

                      <div className="flex items-start justify-between gap-5">

                        <div>

                          <p className="paper-label">
                            {result.type}
                          </p>

                          <h3 className="mt-3 max-w-[650px] font-serif text-[25px] leading-[1.08] tracking-[-0.025em] text-[#17301c] md:text-[29px]">
                            {result.title}
                          </h3>

                        </div>

                        <span className="hidden whitespace-nowrap text-[10px] text-[#8a9889] md:block">
                          {result.meta}
                        </span>

                      </div>

                      <p className="mt-4 max-w-[650px] text-[13px] leading-6 text-[#687769]">
                        {result.description}
                      </p>

                      <div className="mt-5 flex flex-wrap gap-2">

                        {result.tags.map((tag) => (
                          <span
                            key={tag}
                            className="border border-[#c9d6c6] px-2.5 py-1 text-[10px] text-[#647565]"
                          >
                            {tag}
                          </span>
                        ))}

                      </div>

                    </article>
                  ))}

                </div>

                {/* CONTEXT PANEL */}
                <aside className="border-t border-[#d4ded1] bg-[#edf2e9] p-6 lg:border-l lg:border-t-0 md:p-7">

                  <div className="flex items-center justify-between border-b border-[#cbd8c8] pb-4">

                    <p className="paper-label">
                      Context
                    </p>

                    <span className="paper-number">
                      03
                    </span>

                  </div>

                  <p className="mt-6 text-[11px] uppercase tracking-[0.14em] text-[#829181]">
                    Connected entities
                  </p>

                  <div className="mt-5 space-y-4">

                    {/* GENE */}
                    <div className="border border-[#c7d5c4] bg-[#f6f8f3] p-4">

                      <p className="text-[10px] uppercase tracking-[0.12em] text-[#8a998a]">
                        Gene
                      </p>

                      <p className="mt-2 font-serif text-[22px] text-[#17301c]">
                        BRCA1
                      </p>

                      <p className="mt-1 text-[11px] leading-5 text-[#718071]">
                        DNA repair · tumour suppression
                      </p>

                    </div>

                    {/* PROTEIN */}
                    <div className="border border-[#c7d5c4] bg-[#f6f8f3] p-4">

                      <p className="text-[10px] uppercase tracking-[0.12em] text-[#8a998a]">
                        Protein
                      </p>

                      <p className="mt-2 font-serif text-[22px] text-[#17301c]">
                        P38398
                      </p>

                      <p className="mt-1 text-[11px] leading-5 text-[#718071]">
                        Human · 1863 aa
                      </p>

                    </div>

                    {/* PUBLICATIONS */}
                    <div className="border border-[#c7d5c4] bg-[#f6f8f3] p-4">

                      <p className="text-[10px] uppercase tracking-[0.12em] text-[#8a998a]">
                        Publications
                      </p>

                      <p className="mt-2 font-serif text-[22px] text-[#17301c]">
                        128
                      </p>

                      <p className="mt-1 text-[11px] leading-5 text-[#718071]">
                        Related publications
                      </p>

                    </div>

                  </div>

                  {/* OBSERVATION */}
                  <div className="mt-7 border-t border-[#cbd8c8] pt-5">

                    <p className="paper-label">
                      Observation
                    </p>

                    <p className="mt-3 text-[11px] leading-5 text-[#718071]">
                      Related information can be followed from a paper to a
                      gene, protein, pathway, or dataset.
                    </p>

                  </div>

                </aside>

              </div>

            </main>

          </div>

          {/* FIGURE CAPTION */}
          <div className="border-t border-[#cbd8c8] bg-[#f8f9f5] px-6 py-5 md:px-8">

            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">

              <p className="max-w-[780px] text-[11px] leading-5 text-[#718071]">

                <span className="font-medium text-[#506452]">
                  Figure 02.
                </span>{' '}

                Conceptual view of the BioQuery research workspace,
                connecting literature, biological entities, and datasets
                within a common research context.

              </p>

              <p className="paper-number whitespace-nowrap">
                BIOQUERY / WORKSPACE
              </p>

            </div>

          </div>

        </div>

        {/* BOTTOM ANNOTATION */}
        <div className="mt-7 flex flex-col gap-3 border-b border-[#ccd8ca] pb-5 text-[10px] uppercase tracking-[0.16em] text-[#829181] md:flex-row md:items-center md:justify-between">

          <span>
            Research interface / conceptual model
          </span>

          <span>
            Literature · Entities · Evidence
          </span>

        </div>

      </div>
    </section>
  )
}

export default DashboardShowcase