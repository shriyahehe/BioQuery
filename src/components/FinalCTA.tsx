function FinalCTA() {
  return (
    <section
      id="contact"
      className="bg-[#f5f7f0] px-5 py-24 md:px-8 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">

        {/* TOP REFERENCE LINE */}
        <div className="flex flex-col gap-3 border-t border-[#ccd8ca] pt-5 md:flex-row md:items-center md:justify-between">
          <p className="paper-label">
            FIG. 04
          </p>

          <p className="paper-number">
            CONCLUSION / BIOQUERY
          </p>
        </div>

        {/* CONCLUSION PANEL */}
        <div className="mt-10 border border-[#cbd8c8] bg-[#e7eee4]">

          {/* HEADER */}
          <div className="grid border-b border-[#cbd8c8] md:grid-cols-[220px_1fr]">

            <div className="border-b border-[#cbd8c8] bg-[#dfe9dc] p-6 md:border-b-0 md:border-r md:p-8">
              <p className="paper-label">
                Research note
              </p>

              <p className="mt-5 font-serif text-[24px] leading-tight text-[#17301c]">
                A better way
                <br />
                to begin.
              </p>
            </div>

            <div className="bg-[#f8f9f5] p-7 md:p-10">

              <p className="max-w-[760px] font-serif text-[38px] leading-[1.08] tracking-[-0.03em] text-[#17301c] md:text-[54px]">
                Start with a question.
                <br />
                <span className="text-[#6d916f]">
                  Follow the evidence.
                </span>
              </p>

            </div>

          </div>

          {/* BODY */}
          <div className="grid md:grid-cols-[1fr_320px]">

            <div className="bg-[#f8f9f5] p-7 md:p-10">

              <p className="max-w-[700px] text-[15px] leading-7 text-[#5f6f62]">
                BioQuery is designed for the part of biological research
                between asking a question and understanding what the evidence
                is telling you.
              </p>

              <p className="mt-5 max-w-[700px] text-[15px] leading-7 text-[#5f6f62]">
                Search, inspect, connect, and return to the question with
                more context than you started with.
              </p>

              {/* CTA */}
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">

                <a
                  href="#workspace"
                  className="inline-flex min-h-[50px] items-center justify-center gap-4 bg-[#173d22] px-6 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#f5f7f0] transition-colors duration-200 hover:bg-[#24552f]"
                >
                  Explore BioQuery

                  <span className="text-[17px]">
                    ↗
                  </span>
                </a>

                <a
                  href="mailto:hello@bioquery.ai"
                  className="inline-flex min-h-[50px] items-center justify-center border border-[#bfd0bc] bg-[#f5f7f0] px-6 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#304b35] transition-colors duration-200 hover:bg-[#eaf0e7]"
                >
                  Get in touch
                </a>

              </div>

            </div>

            {/* REFERENCE PANEL */}
            <aside className="border-t border-[#cbd8c8] bg-[#e7eee4] p-7 md:border-l md:border-t-0 md:p-8">

              <div className="flex items-center justify-between border-b border-[#c4d2c1] pb-4">

                <p className="paper-label">
                  Reference
                </p>

                <span className="paper-number">
                  04
                </span>

              </div>

              <div className="mt-6 space-y-5">

                <div>
                  <p className="paper-label">
                    Focus
                  </p>

                  <p className="mt-2 text-[12px] leading-5 text-[#647365]">
                    Biological discovery and analysis
                  </p>
                </div>

                <div>
                  <p className="paper-label">
                    Approach
                  </p>

                  <p className="mt-2 text-[12px] leading-5 text-[#647365]">
                    Literature + entities + datasets
                  </p>
                </div>

                <div>
                  <p className="paper-label">
                    Outcome
                  </p>

                  <p className="mt-2 text-[12px] leading-5 text-[#647365]">
                    Faster movement from information to understanding
                  </p>
                </div>

              </div>

              <div className="mt-8 border-t border-[#c4d2c1] pt-5">

                <p className="text-[10px] uppercase leading-5 tracking-[0.14em] text-[#829181]">
                  BIOQUERY / 2026
                </p>

              </div>

            </aside>

          </div>

          {/* CAPTION */}
          <div className="border-t border-[#cbd8c8] bg-[#f8f9f5] px-6 py-5 md:px-8">

            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">

              <p className="max-w-[760px] text-[11px] leading-5 text-[#718071]">
                <span className="font-medium text-[#506452]">
                  Figure 04.
                </span>{' '}
                Closing statement for the BioQuery research workflow,
                emphasizing question-driven investigation and connected
                biological evidence.
              </p>

              <p className="paper-number whitespace-nowrap">
                END / 04
              </p>

            </div>

          </div>

        </div>

      </div>
    </section>
  )
}

export default FinalCTA