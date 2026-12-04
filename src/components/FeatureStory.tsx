import { useState } from 'react'
import { ArrowRight, BookOpen, BrainCircuit, Network, Search, Sparkles } from 'lucide-react'

const stages = [
  {
    number: '01',
    label: 'Find literature',
    eyebrow: 'START WITH A QUESTION',
    title: 'Find the research that matters.',
    description:
      'Search PubMed for relevant scientific literature and bring the papers you need into one focused workspace.',
    detail: 'PubMed literature search',
    note: 'Start with a topic, keyword, or research question.',
    active: 'paper',
  },
  {
    number: '02',
    label: 'Understand a paper',
    eyebrow: 'GO BEYOND THE ABSTRACT',
    title: 'Turn a paper into useful insight.',
    description:
      'Open a paper and use AI-powered analysis to examine its methods, findings, limitations, and research relevance.',
    detail: 'AI-powered paper analysis',
    note: 'Move from reading a paper to understanding what it contributes.',
    active: 'analysis',
  },
  {
    number: '03',
    label: 'Connect the evidence',
    eyebrow: 'BUILD THE BIGGER PICTURE',
    title: 'Bring individual findings into context.',
    description:
      'Assess claims against supporting evidence, explore relationships across your reading, and shape the next steps of your research.',
    detail: 'Evidence analysis & research planning',
    note: 'Keep the reasoning connected to the literature behind it.',
    active: 'evidence',
  },
]

function FeatureStory() {
  const [activeStage, setActiveStage] = useState(0)
  const stage = stages[activeStage]

  return (
    <section
      id="features"
      className="relative overflow-hidden bg-[#f5f7f0] px-6 py-24 md:px-10 md:py-32"
    >
      <div className="mx-auto max-w-[1200px]">
        <div className="mb-14 grid gap-8 border-t border-[#cfdacb] pt-5 md:grid-cols-[180px_1fr]">
          <div>
            <p className="paper-label">FIG. 01</p>
            <p className="mt-3 paper-number">BIOQUERY / HOW IT WORKS</p>
          </div>
          <div className="max-w-[850px]">
            <p className="mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#6c856e]">
              From literature to insight
            </p>
            <h2 className="font-serif text-[48px] leading-[0.96] tracking-[-0.045em] text-[#17301c] md:text-[76px]">
              Research that
              <br />
              <span className="text-[#6d916f]">connects the dots.</span>
            </h2>
            <p className="mt-7 max-w-[700px] text-[16px] leading-8 text-[#526358] md:text-[18px]">
              Follow a research question through the BioQuery workflow: discover
              relevant papers, understand individual findings, and bring evidence
              together to plan what comes next.
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-[28px] border border-[#cfdacb] bg-[#f7f8f3]">
          <div className="grid md:grid-cols-[1.02fr_0.98fr]">
            <div className="relative min-h-[420px] overflow-hidden border-b border-[#cfdacb] bg-[#e7efe3] p-7 md:min-h-[590px] md:border-b-0 md:border-r md:p-10">
              <div
                className="pointer-events-none absolute inset-0 opacity-40"
                style={{
                  backgroundImage:
                    'linear-gradient(#b7c9b4 1px, transparent 1px), linear-gradient(90deg, #b7c9b4 1px, transparent 1px)',
                  backgroundSize: '44px 44px',
                  opacity: 0.18,
                }}
              />
              <div className="relative z-10 flex items-center justify-between">
                <span className="paper-label">Research pathway</span>
                <span className="paper-number">FIG. 01A / INTERACTIVE</span>
              </div>

              <div className="relative mx-auto mt-8 flex min-h-[300px] max-w-[510px] items-center justify-center md:mt-12 md:min-h-[360px]">
                <svg viewBox="0 0 520 350" className="absolute inset-0 h-full w-full" fill="none" aria-hidden="true">
                  <path d="M105 92 L260 175 L410 92 M260 175 L410 270 M105 92 L105 270 L260 175" stroke="#9eb69a" strokeWidth="1.5" strokeDasharray="5 7" />
                  <path d="M105 92 L260 175 L410 270" stroke="#789878" strokeWidth="2" opacity=".65" />
                  <circle cx="105" cy="92" r="46" stroke="#a9c1a5" strokeWidth="1" />
                  <circle cx="260" cy="175" r="57" stroke="#a9c1a5" strokeWidth="1" />
                  <circle cx="410" cy="92" r="46" stroke="#a9c1a5" strokeWidth="1" />
                  <circle cx="410" cy="270" r="46" stroke="#a9c1a5" strokeWidth="1" />
                  <circle cx="105" cy="270" r="35" stroke="#a9c1a5" strokeWidth="1" />
                  <circle cx="260" cy="175" r="7" fill="#17301c" />
                  <circle cx="105" cy="92" r="6" fill={activeStage === 0 ? '#315d39' : '#8eaa8b'} />
                  <circle cx="410" cy="92" r="6" fill={activeStage === 1 ? '#315d39' : '#8eaa8b'} />
                  <circle cx="410" cy="270" r="6" fill={activeStage === 2 ? '#315d39' : '#8eaa8b'} />
                  <circle cx="105" cy="270" r="6" fill="#8eaa8b" />
                </svg>

                <div className="absolute left-[2%] top-[12%] rounded-xl border border-[#c7d7c2] bg-[#f7f8f3]/90 px-3 py-2 shadow-sm">
                  <BookOpen size={16} className="text-[#547653]" />
                  <span className="mt-1 block text-[10px] font-medium text-[#425b45]">Papers</span>
                </div>
                <div className="absolute right-[1%] top-[12%] rounded-xl border border-[#c7d7c2] bg-[#f7f8f3]/90 px-3 py-2 shadow-sm">
                  <BrainCircuit size={16} className="text-[#547653]" />
                  <span className="mt-1 block text-[10px] font-medium text-[#425b45]">Analysis</span>
                </div>
                <div className="absolute bottom-[1%] right-[1%] rounded-xl border border-[#c7d7c2] bg-[#f7f8f3]/90 px-3 py-2 shadow-sm">
                  <Network size={16} className="text-[#547653]" />
                  <span className="mt-1 block text-[10px] font-medium text-[#425b45]">Evidence</span>
                </div>
                <div className="absolute bottom-[1%] left-[1%] rounded-xl border border-[#c7d7c2] bg-[#f7f8f3]/90 px-3 py-2 shadow-sm">
                  <Search size={16} className="text-[#547653]" />
                  <span className="mt-1 block text-[10px] font-medium text-[#425b45]">Question</span>
                </div>
                <div className="relative z-10 flex h-24 w-24 flex-col items-center justify-center rounded-full border border-[#8eaa8b] bg-[#f5f8f1] text-center shadow-[0_8px_28px_rgba(23,48,28,0.08)]">
                  <Sparkles size={18} className="text-[#6d916f]" />
                  <span className="mt-1 text-[11px] font-semibold tracking-wide text-[#17301c]">BioQuery</span>
                  <span className="text-[9px] text-[#708271]">Workspace</span>
                </div>
              </div>

              <div className="relative z-10 mt-3 border-t border-[#c5d5c0] pt-5">
                <p className="paper-label">CURRENT STEP / {stage.number}</p>
                <p className="mt-2 font-serif text-[25px] tracking-[-0.02em] text-[#294631]">{stage.label}</p>
                <p className="mt-1 text-[12px] leading-5 text-[#687b69]">{stage.note}</p>
              </div>
            </div>

            <div className="flex flex-col p-7 md:p-10 lg:p-12">
              <div className="flex items-center justify-between border-b border-[#d3ddd0] pb-4">
                <span className="paper-label">Explore the workflow</span>
                <span className="paper-number">{stage.number} / 03</span>
              </div>

              <div className="mt-7 flex flex-wrap gap-2" role="tablist" aria-label="BioQuery workflow steps">
                {stages.map((item, index) => (
                  <button
                    key={item.number}
                    type="button"
                    role="tab"
                    aria-selected={activeStage === index}
                    onClick={() => setActiveStage(index)}
                    className={`rounded-full border px-3 py-2 text-[11px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d916f] ${
                      activeStage === index
                        ? 'border-[#17301c] bg-[#17301c] text-[#f5f7f0]'
                        : 'border-[#cfdacb] bg-transparent text-[#627364] hover:bg-[#edf2e9]'
                    }`}
                  >
                    <span className="mr-2 opacity-70">{item.number}</span>
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="mt-10 min-h-[250px]" role="tabpanel">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#6d8b6d]">{stage.eyebrow}</p>
                <h3 className="mt-4 max-w-[440px] font-serif text-[36px] leading-[1.04] tracking-[-0.035em] text-[#17301c] md:text-[44px]">
                  {stage.title}
                </h3>
                <p className="mt-6 max-w-[490px] text-[14px] leading-7 text-[#5d6d60] md:text-[15px]">
                  {stage.description}
                </p>

                <div className="mt-7 flex items-center gap-3 border-l-2 border-[#8daa87] bg-[#eef3e9] px-4 py-3">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#71916f]" />
                  <span className="text-[12px] font-medium text-[#4d674f]">{stage.detail}</span>
                </div>
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-[#d3ddd0] pt-6">
                <span className="text-[10px] uppercase tracking-[0.16em] text-[#899688]">A connected research workflow</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveStage((activeStage + stages.length - 1) % stages.length)}
                    className="rounded-full border border-[#cfdacb] px-4 py-2.5 text-[12px] font-medium text-[#526358] transition hover:bg-[#edf2e9]"
                    aria-label="Previous workflow step"
                  >
                    Back
                  </button>
                  {activeStage < stages.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setActiveStage(activeStage + 1)}
                      className="inline-flex items-center gap-2 rounded-full bg-[#17301c] px-5 py-2.5 text-[12px] font-semibold text-[#f5f7f0] transition hover:bg-[#294c31]"
                    >
                      Next step <ArrowRight size={14} />
                    </button>
                  ) : (
                    <a
                      href="#workspace"
                      className="inline-flex items-center gap-2 rounded-full bg-[#17301c] px-5 py-2.5 text-[12px] font-semibold text-[#f5f7f0] transition hover:bg-[#294c31]"
                    >
                      Explore BioQuery <ArrowRight size={14} />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 border-b border-[#cfdacb] pb-5 text-[10px] uppercase tracking-[0.16em] text-[#738473] md:grid-cols-3">
          <div><span className="text-[#a0afa0]">Input</span><span className="ml-3 text-[#5d705f]">Research questions</span></div>
          <div><span className="text-[#a0afa0]">Process</span><span className="ml-3 text-[#5d705f]">Search · Analyze · Assess</span></div>
          <div className="md:text-right"><span className="text-[#a0afa0]">Outcome</span><span className="ml-3 text-[#5d705f]">Connected research context</span></div>
        </div>
      </div>
    </section>
  )
}

export default FeatureStory
