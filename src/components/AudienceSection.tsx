function AudienceSection() {
  const audiences = [
    {
      number: '01',
      title: 'Researchers & scientists',
      description:
        'Trace literature, biological entities, and evidence around a research question without constantly switching between sources.',
      note: 'PRIMARY USERS',
    },
    {
      number: '02',
      title: 'Students & academics',
      description:
        'Build a clearer understanding of unfamiliar biological topics by moving from individual findings to their wider context.',
      note: 'LEARNING / REVIEW',
    },
    {
      number: '03',
      title: 'Biotech & pharma teams',
      description:
        'Bring scattered biological information into a common workspace for early research, exploration, and investigation.',
      note: 'APPLIED RESEARCH',
    },
    {
      number: '04',
      title: 'Data-driven biology',
      description:
        'Connect datasets and biological information so that patterns can be investigated alongside the literature surrounding them.',
      note: 'COMPUTATIONAL WORK',
    },
  ]

  return (
    <section
      id="use-cases"
      className="bg-[#f5f7f0] px-5 py-24 md:px-8 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">

        {/* Intro */}
        <div className="grid gap-10 border-t border-[#ccd8ca] pt-5 md:grid-cols-[180px_1fr]">

          <div>
            <p className="paper-label">
              FIG. 03
            </p>

            <p className="mt-3 paper-number">
              USERS / CONTEXT
            </p>
          </div>

          <div className="max-w-[850px]">

            <p className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#6c856e]">
              Built around biological research
            </p>

            <h2 className="font-serif text-[52px] leading-[0.96] tracking-[-0.045em] text-[#17301c] md:text-[76px]">
              Different questions.
              <br />
              <span className="text-[#6d916f]">
                Same workspace.
              </span>
            </h2>

            <p className="mt-8 max-w-[720px] text-[17px] leading-8 text-[#526358] md:text-[19px]">
              BioQuery is designed for people who work with biological
              information at different stages — from learning and literature
              review to active research and computational analysis.
            </p>

          </div>
        </div>

        {/* Research note */}
        <div className="mt-14 grid border-y border-[#ccd8ca] md:grid-cols-[180px_1fr]">

          <div className="border-b border-[#ccd8ca] p-5 md:border-b-0 md:border-r">
            <p className="paper-label">
              NOTE
            </p>
          </div>

          <div className="p-6 md:p-8">
            <p className="max-w-[760px] font-serif text-[22px] leading-[1.45] text-[#314b36] md:text-[27px]">
              “The useful part is not simply finding information. It is being
              able to understand how the information connects.”
            </p>

            <p className="mt-4 text-[10px] uppercase tracking-[0.16em] text-[#829181]">
              — BioQuery design principle
            </p>
          </div>

        </div>

        {/* Audience list */}
        <div className="mt-16">

          <div className="mb-5 flex items-center justify-between">
            <p className="paper-label">
              Intended users
            </p>

            <p className="paper-number">
              N = 04
            </p>
          </div>

          <div className="border-y border-[#cbd8c8]">

            {audiences.map((audience, index) => (
              <article
                key={audience.number}
                className={`group grid gap-6 px-5 py-7 transition-colors duration-200 hover:bg-[#edf2e9] md:grid-cols-[90px_1fr_170px] md:items-start md:px-7 md:py-9 ${
                  index !== audiences.length - 1
                    ? 'border-b border-[#d4ded1]'
                    : ''
                }`}
              >

                {/* Number */}
                <div className="flex items-center gap-3">

                  <span className="font-serif text-[25px] text-[#6d916f]">
                    {audience.number}
                  </span>

                  <span className="hidden h-px w-8 bg-[#b9cbb7] md:block" />

                </div>

                {/* Main content */}
                <div>

                  <h3 className="font-serif text-[28px] leading-tight tracking-[-0.025em] text-[#17301c] md:text-[34px]">
                    {audience.title}
                  </h3>

                  <p className="mt-3 max-w-[650px] text-[14px] leading-6 text-[#647466] md:text-[15px]">
                    {audience.description}
                  </p>

                </div>

                {/* Classification */}
                <div className="pt-1 md:text-right">

                  <span className="text-[9px] font-medium uppercase tracking-[0.16em] text-[#7a8c7b]">
                    {audience.note}
                  </span>

                  <div className="mt-4 hidden justify-end md:flex">
                    <span className="text-[18px] text-[#88a287] transition-transform duration-200 group-hover:translate-x-1">
                      ↗
                    </span>
                  </div>

                </div>

              </article>
            ))}

          </div>

        </div>

        {/* Bottom annotation */}
        <div className="mt-8 flex flex-col gap-3 border-b border-[#ccd8ca] pb-5 text-[10px] uppercase tracking-[0.16em] text-[#829181] md:flex-row md:items-center md:justify-between">

          <span>
            BioQuery / Intended use
          </span>

          <span>
            Research · Education · Discovery
          </span>

        </div>

      </div>
    </section>
  )
}

export default AudienceSection