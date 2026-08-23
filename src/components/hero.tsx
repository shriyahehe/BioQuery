function Hero() {
  return (
    <section className="px-5 pb-8 pt-2 md:px-8">
      <div className="relative mx-auto min-h-[680px] max-w-[1200px] overflow-hidden rounded-[32px] border border-[#d3dfcf] bg-[#f0f5ec]">

        {/* Subtle paper texture */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.28]"
          style={{
            backgroundImage:
              'radial-gradient(#9eaf9c 0.7px, transparent 0.7px)',
            backgroundSize: '8px 8px',
          }}
        />

        {/* DNA illustration */}
        <div className="pointer-events-none absolute right-[-90px] top-[40px] h-[650px] w-[520px] opacity-[0.55] md:right-[-20px]">
          <svg
            viewBox="0 0 520 650"
            className="h-full w-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M120 30
                 C330 110 430 170 350 270
                 C290 345 105 360 115 455
                 C125 545 300 570 430 635"
              stroke="#8faf8e"
              strokeWidth="4"
              strokeLinecap="round"
            />

            <path
              d="M410 30
                 C200 110 100 170 170 270
                 C230 345 415 360 405 455
                 C395 545 220 570 90 635"
              stroke="#9fbc9d"
              strokeWidth="4"
              strokeLinecap="round"
            />

            {/* DNA rungs */}
            <path
              d="M145 105 L390 145"
              stroke="#a9c1a5"
              strokeWidth="4"
              strokeLinecap="round"
            />

            <path
              d="M118 190 L397 225"
              stroke="#a9c1a5"
              strokeWidth="4"
              strokeLinecap="round"
            />

            <path
              d="M145 285 L375 315"
              stroke="#a9c1a5"
              strokeWidth="4"
              strokeLinecap="round"
            />

            <path
              d="M155 380 L365 405"
              stroke="#a9c1a5"
              strokeWidth="4"
              strokeLinecap="round"
            />

            <path
              d="M125 480 L390 510"
              stroke="#a9c1a5"
              strokeWidth="4"
              strokeLinecap="round"
            />

            <path
              d="M110 575 L410 610"
              stroke="#a9c1a5"
              strokeWidth="4"
              strokeLinecap="round"
            />

            {/* DNA nodes */}
            <circle cx="120" cy="30" r="16" fill="#bdd0b9" />
            <circle cx="410" cy="30" r="16" fill="#8baa88" />

            <circle cx="145" cy="285" r="12" fill="#c5d8c1" />
            <circle cx="375" cy="315" r="12" fill="#91b18d" />

            <circle cx="155" cy="380" r="12" fill="#c5d8c1" />
            <circle cx="365" cy="405" r="12" fill="#91b18d" />

            <circle cx="125" cy="480" r="13" fill="#c5d8c1" />
            <circle cx="390" cy="510" r="13" fill="#91b18d" />
          </svg>
        </div>

        {/* Main content */}
        <div className="relative z-10 flex min-h-[680px] flex-col justify-between px-8 pb-8 pt-20 md:px-12 md:pb-10 md:pt-24">

          <div className="max-w-[900px]">

            {/* Label */}
            <div className="mb-9 inline-flex items-center gap-3 rounded-full border border-[#c8d9c4] bg-[#f5f8f2] px-4 py-2">
              <span className="text-[13px] text-[#6c8b6d]">
                ✧
              </span>

              <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#55725a]">
                AI-powered bioinformatics platform
              </span>
            </div>

            {/* Main heading */}
            <h1 className="font-serif text-[58px] leading-[0.91] tracking-[-0.05em] text-[#102b18] sm:text-[72px] md:text-[92px] lg:text-[104px]">
              Understand
              <br />

              biology.

              <br />

              <span className="text-[#6b906e]">
                Accelerate discovery.
              </span>
            </h1>

            {/* Description */}
            <p className="mt-10 max-w-[790px] text-[17px] leading-8 text-[#53675a] md:text-[19px]">
              BioQuery helps researchers search, analyze, and understand
              scientific literature, genes, proteins, and datasets — all in
              one intelligent workspace.
            </p>

            {/* Buttons */}
            <div className="mt-9 flex flex-wrap gap-4">

              {/* PRIMARY BUTTON */}
              <a
                href="#workspace"
                className="hero-primary-button inline-flex items-center gap-3 rounded-full bg-[#123b1d] px-7 py-4 text-[13px] font-semibold shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1b4d27]"
              >
                <span className="!text-white">
                  Explore BioQuery
                </span>

                <span className="!text-white text-[16px]">
                  ↗
                </span>
              </a>

              {/* SECONDARY BUTTON */}
              <a
                href="#contact"
                className="inline-flex items-center rounded-full border border-[#c5d6c1] bg-[#f5f8f2] px-7 py-4 text-[13px] font-medium text-[#294631] transition-all duration-200 hover:border-[#9fb79d] hover:bg-white"
              >
                Request a demo
              </a>

            </div>

          </div>

          {/* Research-style footer */}
          <div className="mt-20 border-t border-[#ccd8ca] pt-5">
            <div className="flex flex-col gap-4 text-[10px] uppercase tracking-[0.18em] text-[#708271] sm:flex-row sm:items-center sm:justify-between">

              <span>
                From discovery to understanding
              </span>

              <span className="flex items-center gap-2 normal-case tracking-normal">
                <span className="h-1.5 w-1.5 rounded-full bg-[#709171]" />
                Built for modern biological research
              </span>

            </div>
          </div>

        </div>
      </div>
    </section>
  )
}

export default Hero