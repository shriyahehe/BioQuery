import { useEffect, useState } from 'react'
import { FileText, Loader2, Search, Sparkles, Upload } from 'lucide-react'

import { analyzePaperEvidence } from '../lib/evidenceAnalysis'
import type { EvidenceAnalysis } from '../lib/evidenceAnalysis'
import { getPmcFullText, uploadPaperPdf } from '../lib/paperSources'
import type { IngestedPaper } from '../lib/paperSources'

type Props = {
  pmid: string
  title: string
}

const buttonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 border border-[#cbd7c6] bg-white px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#355036] transition hover:bg-[#eef3e9] disabled:cursor-not-allowed disabled:opacity-50'

export default function PaperEvidencePanel({ pmid, title }: Props) {
  const [paper, setPaper] = useState<IngestedPaper | null>(null)
  const [loadingSource, setLoadingSource] = useState(false)
  const [sourceError, setSourceError] = useState('')
  const [analysis, setAnalysis] = useState<EvidenceAnalysis | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [expandedPassages, setExpandedPassages] = useState(false)
  const [pendingPassageId, setPendingPassageId] = useState<string | null>(null)

  useEffect(() => {
    if (!pendingPassageId || !expandedPassages) return
    document.getElementById(`evidence-${pendingPassageId}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
    setPendingPassageId(null)
  }, [expandedPassages, pendingPassageId])

  async function retrievePmc() {
    setLoadingSource(true)
    setSourceError('')
    setAnalysis(null)
    setAnalysisError('')
    try {
      const result = await getPmcFullText(pmid)
      setPaper(result)
    } catch (error) {
      setPaper(null)
      setSourceError(error instanceof Error ? error.message : 'Unable to retrieve PMC full text.')
    } finally {
      setLoadingSource(false)
    }
  }

  async function handlePdfUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setLoadingSource(true)
    setSourceError('')
    setAnalysis(null)
    setAnalysisError('')
    try {
      const result = await uploadPaperPdf(file)
      setPaper(result)
    } catch (error) {
      setPaper(null)
      setSourceError(error instanceof Error ? error.message : 'Unable to read this PDF.')
    } finally {
      setLoadingSource(false)
    }
  }

  async function runEvidenceAnalysis() {
    if (!paper?.passages.length) return
    setAnalyzing(true)
    setAnalysis(null)
    setAnalysisError('')
    try {
      const result = await analyzePaperEvidence({
        title: paper.title || title,
        source_type: paper.source_type,
        source_id: paper.source_id || paper.pmcid || paper.pmid || null,
        source_url: paper.source_url || null,
        passages: paper.passages.map((passage) => ({
          passage_id: passage.passage_id,
          section: passage.section,
          text: passage.text,
          page: passage.page ?? null,
        })),
      })
      setAnalysis(result)
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : 'Evidence analysis failed.')
    } finally {
      setAnalyzing(false)
    }
  }

  const visiblePassages = expandedPassages
    ? paper?.passages ?? []
    : (paper?.passages ?? []).slice(0, 3)

  return (
    <section className="mt-10 border-y border-[#d9dfd6] py-7">
      <div className="mb-5 flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#d5dfd1] bg-[#f0f5ed] text-[#52704e]">
          <FileText size={16} />
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#5f765d]">
            Full-text evidence
          </p>
          <h3 className="mt-1 font-serif text-2xl text-[#243b27]">
            Work from the paper, not just its abstract.
          </h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#718071]">
            Retrieve an available PMC article or upload a text-based PDF. BioQuery will analyse the extracted passages and verify each citation against the supplied source.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={retrievePmc} disabled={loadingSource || analyzing} className={buttonClass}>
          {loadingSource ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
          Retrieve PMC full text
        </button>
        <label className={`${buttonClass} cursor-pointer`}>
          <Upload size={14} />
          Upload PDF
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={handlePdfUpload}
            disabled={loadingSource || analyzing}
          />
        </label>
        <span className="text-[10px] text-[#899487]">PDF limit: 15 MB · 100 pages · selectable text required</span>
      </div>

      {sourceError && (
        <div role="alert" className="mt-4 border border-[#e1c7c1] bg-[#fff8f6] px-4 py-3 text-sm text-[#8b5148]">
          {sourceError}
        </div>
      )}

      {paper && (
        <div className="mt-6 border border-[#d5dfd1] bg-[#f7f9f4] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#71806f]">
                {paper.source_type === 'pmc_full_text' ? 'PubMed Central full text' : 'Uploaded PDF'}
              </p>
              <h4 className="mt-1 font-serif text-lg text-[#263d29]">{paper.title || title}</h4>
              <p className="mt-1 text-xs text-[#788476]">
                {paper.passage_count} passages · {paper.truncated ? 'Source excerpt capped at 150,000 characters' : 'Extracted source text'}
              </p>
            </div>
            <button type="button" onClick={runEvidenceAnalysis} disabled={analyzing || !paper.passages.length} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 bg-[#294b2f] px-5 py-2 text-[10px] font-semibold uppercase tracking-[0.13em] text-white transition hover:bg-[#1f3c25] disabled:cursor-not-allowed disabled:opacity-60">
              {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {analyzing ? 'Analysing source' : 'Analyse with evidence'}
            </button>
          </div>

          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between">
              <h5 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#647161]">Extracted passages</h5>
              <span className="text-[10px] text-[#899487]">Stable source locators</span>
            </div>
            {visiblePassages.map((passage) => (
              <article id={`evidence-${passage.passage_id}`} key={passage.passage_id} className="border-l-2 border-[#9aaf94] bg-white px-4 py-3">
                <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#61765d]">
                  <span>{passage.section}</span>
                  <span>·</span>
                  <span>{passage.page ? `Page ${passage.page}` : passage.passage_id}</span>
                  <span className="ml-auto font-mono normal-case tracking-normal text-[#899487]">{passage.passage_id}</span>
                </div>
                <p className="whitespace-pre-line text-xs leading-6 text-[#526052]">{passage.text}</p>
              </article>
            ))}
            {paper.passages.length > 3 && (
              <button type="button" onClick={() => setExpandedPassages((value) => !value)} className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#52704e] underline underline-offset-4">
                {expandedPassages ? 'Show fewer passages' : `Show all ${paper.passages.length} passages`}
              </button>
            )}
          </div>
        </div>
      )}

      {analysisError && (
        <div role="alert" className="mt-4 border border-[#e1c7c1] bg-[#fff8f6] px-4 py-3 text-sm text-[#8b5148]">
          {analysisError}
        </div>
      )}

      {analysis && (
        <div className="mt-6 space-y-5">
          <div className="border border-[#cbd8c7] bg-[#f0f5ed] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#4d7049]">Evidence-grounded summary</p>
              <span className="text-[10px] text-[#61765d]">
                {analysis.citation_validation.accepted_claims} verified · {analysis.citation_validation.rejected_claims} rejected
              </span>
            </div>
            <p className="mt-3 text-sm leading-7 text-[#435044]">{analysis.overall_summary}</p>
            <div className="mt-4 grid gap-4 border-t border-[#d5dfd1] pt-4 md:grid-cols-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71806f]">Research question</p>
                <p className="mt-2 text-sm leading-6 text-[#435044]">{analysis.research_question}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71806f]">Methods</p>
                <p className="mt-2 text-sm leading-6 text-[#435044]">{analysis.methods_summary}</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#647161]">Claims and their source evidence</h4>
            {analysis.claims.length === 0 ? (
              <p className="border border-[#d5dfd1] bg-white p-4 text-sm text-[#718071]">No claims passed citation validation. The supplied passages may not contain enough evidence for a supported conclusion.</p>
            ) : analysis.claims.map((claim, index) => (
              <article key={`${claim.category}-${index}`} className="border border-[#d5dfd1] bg-white p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#60775b]">{claim.category.replace('_', ' ')}</span>
                  <span className="border border-[#cbd8c7] px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#4f704a]">Citation verified</span>
                </div>
                <p className="mt-3 text-sm font-medium leading-6 text-[#2d402f]">{claim.statement}</p>
                <p className="mt-2 text-xs leading-6 text-[#718071]">{claim.reasoning}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {claim.evidence_passage_ids.map((id) => (
                    <button key={id} type="button" onClick={() => { setExpandedPassages(true); setPendingPassageId(id) }} className="border border-[#d5dfd1] bg-[#f7f9f4] px-2 py-1 font-mono text-[10px] text-[#52704e] underline underline-offset-2">
                      {id}
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
