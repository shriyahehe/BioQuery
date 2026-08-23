function Footer() {
  return (
    <footer
      id="footer"
      className="bg-[#e7eee4] px-5 pb-8 pt-16 md:px-8 md:pt-20"
    >
      <div className="mx-auto max-w-[1200px]">

        {/* TOP REFERENCE LINE */}
        <div className="flex flex-col gap-3 border-t border-[#c4d2c1] pt-5 md:flex-row md:items-center md:justify-between">
          <p className="paper-label">
            BIOQUERY / PUBLICATION
          </p>

          <p className="paper-number">
            END MATTER / 2026
          </p>
        </div>

        {/* MAIN FOOTER */}
        <div className="grid border-b border-[#c4d2c1] py-12 md:grid-cols-[1.2fr_0.8fr] md:py-16">

          {/* BRAND */}
          <div className="border-b border-[#c4d2c1] pb-10 md:border-b-0 md:border-r md:pb-0 md:pr-12">

            <div className="flex items-center gap-3">

              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#17301c] text-[15px] font-semibold text-[#f5f7f0]">
                B
              </span>

              <span className="text-[20px] font-semibold tracking-[-0.03em] text-[#17301c]">
                BioQuery
              </span>

            </div>

            <p className="mt-7 max-w-[470px] font-serif text-[27px] leading-[1.25] tracking-[-0.02em] text-[#294631] md:text-[32px]">
              Making biological information easier to explore,
              <span className="text-[#6d916f]">
                {' '}connect, and understand.
              </span>
            </p>

            <p className="mt-6 max-w-[500px] text-[13px] leading-6 text-[#687769]">
              A research-oriented workspace for exploring literature,
              biological entities, datasets, and the relationships between
              them.
            </p>

          </div>

          {/* NAVIGATION */}
          <div className="grid grid-cols-2 gap-8 pt-10 md:pl-12 md:pt-0">

            <div>

              <p className="paper-label">
                Navigate
              </p>

              <div className="mt-5 space-y-3">

                <a
                  href="#features"
                  className="block text-[12px] text-[#5f705f] transition-colors hover:text-[#17301c]"
                >
                  Features
                </a>

                <a
                  href="#workspace"
                  className="block text-[12px] text-[#5f705f] transition-colors hover:text-[#17301c]"
                >
                  Workspace
                </a>

                <a
                  href="#use-cases"
                  className="block text-[12px] text-[#5f705f] transition-colors hover:text-[#17301c]"
                >
                  Who is it for?
                </a>

                <a
                  href="#contact"
                  className="block text-[12px] text-[#5f705f] transition-colors hover:text-[#17301c]"
                >
                  Contact
                </a>

              </div>

            </div>

            <div>

              <p className="paper-label">
                Connect
              </p>

              <div className="mt-5 space-y-3">

                <a
                  href="#"
                  className="block text-[12px] text-[#5f705f] transition-colors hover:text-[#17301c]"
                >
                  LinkedIn
                </a>

                <a
                  href="#"
                  className="block text-[12px] text-[#5f705f] transition-colors hover:text-[#17301c]"
                >
                  Instagram
                </a>

                <a
                  href="mailto:hello@bioquery.ai"
                  className="block text-[12px] text-[#5f705f] transition-colors hover:text-[#17301c]"
                >
                  Email
                </a>

              </div>

            </div>

          </div>

        </div>

        {/* PUBLICATION METADATA */}
        <div className="grid border-b border-[#c4d2c1] md:grid-cols-3">

          <div className="border-b border-[#c4d2c1] p-5 md:border-b-0 md:border-r md:p-6">

            <p className="paper-label">
              Subject
            </p>

            <p className="mt-3 text-[12px] text-[#647365]">
              Bioinformatics & biological research
            </p>

          </div>

          <div className="border-b border-[#c4d2c1] p-5 md:border-b-0 md:border-r md:p-6">

            <p className="paper-label">
              Focus
            </p>

            <p className="mt-3 text-[12px] text-[#647365]">
              Discovery · Analysis · Context
            </p>

          </div>

          <div className="p-5 md:p-6">

            <p className="paper-label">
              Status
            </p>

            <p className="mt-3 text-[12px] text-[#647365]">
              Research platform / 2026
            </p>

          </div>

        </div>

        {/* BOTTOM */}
        <div className="flex flex-col gap-4 pt-6 text-[10px] uppercase tracking-[0.15em] text-[#829181] md:flex-row md:items-center md:justify-between">

          <span>
            © 2026 BioQuery
          </span>

          <span>
            Built for biological discovery
          </span>

          <span>
            End of document
          </span>

        </div>

      </div>
    </footer>
  )
}

export default Footer