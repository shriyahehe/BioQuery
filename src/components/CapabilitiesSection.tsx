function CapabilitiesSection() {
  const capabilities = [
    {
      number: '01',
      label: 'LITERATURE',
      title: 'Find the evidence.',
      text: 'Search scientific literature and bring relevant findings into the same working context.',
      detail: 'Papers · References · Topics',
    },
    {
      number: '02',
      label: 'BIOLOGICAL ENTITIES',
      title: 'Trace the biology.',
      text: 'Move between genes, proteins, pathways, and related biological entities without losing context.',
      detail: 'Genes · Proteins · Pathways',
    },
    {
      number: '03',
      label: 'DATASETS',
      title: 'Examine the data.',
      text: 'Connect datasets and experimental observations to the biological questions they help investigate.',
      detail: 'Expression · Experiments · Datasets',
    },
    {
      number: '04',
      label: 'SYNTHESIS',
      title: 'Build the picture.',
      text: 'Bring scattered pieces of evidence together so patterns and relationships become easier to understand.',
      detail: 'Connections · Context · Evidence',
    },
  ]

  return (
    <section
      id="features"
      className="bg-[#f5f7f0] px-5 py-24 md:px-8 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">

        {/* TOP RULE / FIGURE LABEL */}
        <div className="grid gap-8 border-t border-[#ccd8ca] pt-5 md:grid-cols-[180px_1fr]">

          <div>
            <p className="paper-label">
              FIG. 03
            </p>

            <p className="mt-3 paper-number">
              METHODS / 01
            </p>
          </div>

          <div className="max-w-[850px]">

            <p className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#6c856e]">
              From information to interpretation
            </p>

            <h2 className="font-serif text-[52px] leading-[0.96] tracking-[-0.045em] text-[#17301c] md:text-[76px]">
              Research,
              <br />
              <span className="text-[#6d916f]">
                connected.
              </span>
            </h2>

            <p className="mt-8 max-w-[720px] text-[17px] leading-8 text-[#526358] md:text-[19px]">
              BioQuery brings the major pieces of biological investigation
              into one place — from finding evidence to understanding the
              relationships within it.
            </p>

          </div>
        </div>

        {/* METHODS FIGURE */}
        <div className="mt-16 border border-[#cbd8c8] bg-[#edf2e9]">

          {/* FIGURE HEADER */}
          <div className="flex flex-col justify-between gap-4 border-b border-[#cbd8c8] bg-[#f8f9f5] px-6 py-5 md:flex-row md:items-center md:px-8">

            <div className="flex items-center gap-4">

              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#b9cbb7] text-[10px] font-medium text-[#617562]">
                03
              </span>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#536856]">
                  Research capabilities
                </p>

                <p className="mt-1 text-[11px] text-[#879487]">
                  Search · Analyse · Connect · Understand
                </p>
              </div>

            </div>

            <p className="paper-number">
              FIG. 03A / ANALYTICAL WORKFLOW
            </p>

          </div>

          {/* INTRODUCTION */}
          <div className="grid border-b border-[#cbd8c8] md:grid-cols-[220px_1fr]">

            <div className="border-b border-[#cbd8c8] bg-[#e5ece2] p-6 md:border-b-0 md:border-r md:p-7">

              <p className="paper-label">
                Procedure
              </p>

              <p className="mt-5 font-serif text-[25px] leading-tight text-[#17301c]">
                Four stages of
                <br />
                investigation.
              </p>

            </div>

            <div className="bg-[#f8f9f5] p-6 md:p-8">

              <p className="max-w-[700px] text-[14px] leading-7 text-[#647365]">
                Biological research rarely follows a single straight path.
                Information is discovered, compared, connected, and
                interpreted repeatedly. BioQuery is designed around that
                process.
              </p>

              <div className="mt-7 flex flex-wrap gap-x-8 gap-y-3 text-[10px] uppercase tracking-[0.15em] text-[#829181]">

                <span>
                  01 / Discovery
                </span>

                <span>
                  02 / Inspection
                </span>

                <span>
                  03 / Connection
                </span>

                <span>
                  04 / Synthesis
                </span>

              </div>

            </div>

          </div>

          {/* CAPABILITY LIST */}
          <div className="divide-y divide-[#cbd8c8]">

            {capabilities.map((item) => (
              <article
                key={item.number}
                className="grid transition-colors duration-200 hover:bg-[#f1f4ee] md:grid-cols-[120px_180px_1fr_220px]"
              >

                {/* NUMBER */}
                <div className="border-b border-[#cbd8c8] bg-[#e7eee4] px-6 py-7 md:border-b-0 md:border-r">

                  <span className="font-serif text-[25px] text-[#6d916f]">
                    {item.number}
                  </span>

                </div>

                {/* LABEL */}
                <div className="border-b border-[#cbd8c8] px-6 py-7 md:border-b-0 md:border-r">

                  <p className="paper-label">
                    {item.label}
                  </p>

                </div>

                {/* CONTENT */}
                <div className="px-6 py-7 md:px-8">

                  <h3 className="font-serif text-[30px] leading-tight tracking-[-0.025em] text-[#17301c]">
                    {item.title}
                  </h3>

                  <p className="mt-3 max-w-[560px] text-[13px] leading-6 text-[#687769]">
                    {item.text}
                  </p>

                </div>

                {/* DETAIL */}
                <div className="flex items-start border-t border-[#cbd8c8] px-6 py-7 md:border-l md:border-t-0">

                  <div>

                    <p className="paper-label">
                      Includes
                    </p>

                    <p className="mt-3 text-[11px] leading-5 text-[#718071]">
                      {item.detail}
                    </p>

                  </div>

                </div>

              </article>
            ))}

          </div>

          {/* ANALYSIS NOTE */}
          <div className="grid border-t border-[#cbd8c8] md:grid-cols-[1fr_280px]">

            <div className="bg-[#f8f9f5] p-6 md:p-8">

              <p className="paper-label">
                Analytical note
              </p>

              <p className="mt-5 max-w-[700px] font-serif text-[25px] leading-[1.2] text-[#17301c] md:text-[30px]">
                The value is not only in finding information,
                <span className="text-[#6d916f]">
                  {' '}but in seeing how the pieces relate.
                </span>
              </p>

            </div>

            <div className="border-t border-[#cbd8c8] bg-[#e7eee4] p-6 md:border-l md:border-t-0 md:p-8">

              <p className="paper-label">
                FIG. 03B
              </p>

              <p className="mt-4 text-[11px] leading-5 text-[#718071]">
                A connected research environment reduces the need to move
                repeatedly between disconnected sources and tools.
              </p>

            </div>

          </div>

          {/* CAPTION */}
          <div className="border-t border-[#cbd8c8] bg-[#f8f9f5] px-6 py-5 md:px-8">

            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">

              <p className="max-w-[760px] text-[11px] leading-5 text-[#718071]">

                <span className="font-medium text-[#506452]">
                  Figure 03.
                </span>{' '}

                Conceptual representation of the BioQuery analytical workflow,
                moving from discovery through biological context and evidence
                synthesis.

              </p>

              <p className="paper-number whitespace-nowrap">
                BIOQUERY / METHODS
              </p>

            </div>

          </div>

        </div>

        {/* BOTTOM REFERENCE LINE */}
        <div className="mt-7 flex flex-col gap-3 border-b border-[#ccd8ca] pb-5 text-[10px] uppercase tracking-[0.16em] text-[#829181] md:flex-row md:items-center md:justify-between">

          <span>
            Analytical workflow / conceptual model
          </span>

          <span>
            Discovery · Context · Evidence
          </span>

        </div>

      </div>
    </section>
  )
}

export default CapabilitiesSection