
import { useState } from 'react'
import {
  FileText,
  Loader2,
  Search,
  Sparkles,
  Upload,
  ShieldCheck,
  AlertTriangle,
  CircleHelp,
  CheckCircle2,
  MinusCircle,
} from 'lucide-react'

import { analyzePaperEvidence } from '../lib/evidenceAnalysis'
import type {
  EvidenceAnalysis,
  EvidenceSupportStatus,
} from '../lib/evidenceAnalysis'

import { getPmcFullText, uploadPaperPdf } from '../lib/paperSources'
import type { IngestedPaper } from '../lib/paperSources'

type Props = {
  pmid: string
  title: string
}

const buttonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 border border-[#cbd7c6] bg-white px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#355036] transition hover:bg-[#eef3e9] disabled:cursor-not-allowed disabled:opacity-50'

function getAssessmentPresentation(status?: EvidenceSupportStatus) {
  switch (status) {
    case 'supported':
      return {
        label: 'Supported',
        description: 'The cited evidence supports this claim.',
        icon: CheckCircle2,
        className: 'border-[#c5d9c0] bg-[#f0f6ed] text-[#426b3d]',
      }

    case 'partially_supported':
      return {
        label: 'Partially supported',
        description: 'The cited evidence supports only part of this claim.',
        icon: MinusCircle,
        className: 'border-[#e5d8b9] bg-[#fbf7eb] text-[#8a6a2d]',
      }

    case 'contradicted':
      return {
        label: 'Contradicted',
        description: 'The cited evidence conflicts with this claim.',
        icon: AlertTriangle,
        className: 'border-[#e2c6c1] bg-[#fff4f1] text-[#9b5147]',
      }

    case 'insufficient_evidence':
      return {
        label: 'Insufficient evidence',
        description: 'The cited passages do not establish this claim.',
        icon: CircleHelp,
        className: 'border-[#d7dcd3] bg-[#f5f6f3] text-[#657064]',
      }

    default:
      return {
        label: 'Not assessed',
        description: 'Semantic evidence assessment was not completed.',
        icon: CircleHelp,
        className: 'border-[#d7dcd3] bg-[#f5f6f3] text-[#657064]',
      }
  }
}

function getConfidencePresentation(confidence?: string) {
  switch (confidence) {
    case 'high':
      return 'High confidence'
    case 'medium':
      return 'Medium confidence'
    case 'low':
      return 'Low confidence'
    default:
      return 'Confidence unavailable'
  }
}

export default function PaperEvidencePanel({ pmid, title }: Props) {
  const [paper, setPaper] = useState<IngestedPaper | null>(null)
  const [loadingSource, setLoadingSource] = useState(false)
  const [sourceError, setSourceError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [analysis, setAnalysis] = useState<EvidenceAnalysis | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState('')

  async function retrievePmc() {
    setLoadingSource(true)
    setSourceError('')
    setSuccessMessage('')
    setAnalysis(null)
    setAnalysisError('')

    try {
      const result = await getPmcFullText(pmid)
      setPaper(result)
      setSuccessMessage(
        'Full text retrieved successfully. Ready for evidence analysis.',
      )
    } catch (error) {
      setPaper(null)
      setSourceError(
        error instanceof Error
          ? error.message
          : 'Unable to retrieve PMC full text.',
      )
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
    setSuccessMessage('')
    setAnalysis(null)
    setAnalysisError('')

    try {
      const result = await uploadPaperPdf(file)
      setPaper(result)
      setSuccessMessage(
        'Paper uploaded successfully. Your PDF is ready for evidence analysis.',
      )
    } catch (error) {
      setPaper(null)
      setSourceError(
        error instanceof Error
          ? error.message
          : 'Unable to read this PDF.',
      )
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
      setAnalysisError(
        error instanceof Error
          ? error.message
          : 'Evidence analysis failed.',
      )
    } finally {
      setAnalyzing(false)
    }
  }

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
            Full-text evidence
          </h3>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={retrievePmc}
          disabled={loadingSource || analyzing}
          className={buttonClass}
        >
          {loadingSource ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Search size={14} />
          )}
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

        <span className="text-[10px] text-[#899487]">
          PDF limit: 15 MB · 100 pages · selectable text required
        </span>
      </div>

      {sourceError && (
        <div
          role="alert"
          className="mt-4 border border-[#e1c7c1] bg-[#fff8f6] px-4 py-3 text-sm text-[#8b5148]"
        >
          {sourceError}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mt-5 flex items-start gap-3 border border-[#c5d9c0] bg-[#f0f6ed] px-4 py-3"
        >
          <CheckCircle2
            size={17}
            className="mt-0.5 shrink-0 text-[#426b3d]"
          />

          <div>
            <p className="text-xs font-semibold text-[#426b3d]">
              {successMessage}
            </p>
            <p className="mt-1 text-[11px] text-[#718071]">
              Your source has been processed successfully.
            </p>
          </div>
        </div>
      )}

      {paper && (
        <div className="mt-6 border border-[#d5dfd1] bg-[#f7f9f4] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#71806f]">
                {paper.source_type === 'pmc_full_text'
                  ? 'PubMed Central full text'
                  : 'Uploaded PDF'}
              </p>

              <h4 className="mt-1 font-serif text-lg text-[#263d29]">
                {paper.title || title}
              </h4>

              <p className="mt-1 text-xs text-[#788476]">
                {paper.passage_count} passages prepared for evidence analysis
                {paper.truncated
                  ? ' · Source excerpt capped at 150,000 characters'
                  : ''}
              </p>
            </div>

            <button
              type="button"
              onClick={runEvidenceAnalysis}
              disabled={analyzing || !paper.passages.length}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 bg-[#294b2f] px-5 py-2 text-[10px] font-semibold uppercase tracking-[0.13em] text-white transition hover:bg-[#1f3c25] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {analyzing ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Sparkles size={14} />
              )}

              {analyzing ? 'Analysing source' : 'Analyse with evidence'}
            </button>
          </div>
        </div>
      )}

      {analysisError && (
        <div
          role="alert"
          className="mt-4 border border-[#e1c7c1] bg-[#fff8f6] px-4 py-3 text-sm text-[#8b5148]"
        >
          {analysisError}
        </div>
      )}

      {analysis && (
        <div className="mt-6 space-y-5">
          <div className="border border-[#cbd8c7] bg-[#f0f5ed] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#4d7049]">
                Evidence-grounded summary
              </p>

              <span className="text-[10px] text-[#61765d]">
                {analysis.citation_validation.accepted_claims} citation
                locators verified ·{' '}
                {analysis.citation_validation.rejected_claims} rejected
              </span>
            </div>

            <p className="mt-3 text-sm leading-7 text-[#435044]">
              {analysis.overall_summary}
            </p>

            <div className="mt-4 grid gap-4 border-t border-[#d5dfd1] pt-4 md:grid-cols-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71806f]">
                  Research question
                </p>

                <p className="mt-2 text-sm leading-6 text-[#435044]">
                  {analysis.research_question}
                </p>
              </div>

              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71806f]">
                  Methods
                </p>

                <p className="mt-2 text-sm leading-6 text-[#435044]">
                  {analysis.methods_summary}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#647161]">
              Claims and their source evidence
            </h4>

            {analysis.claims.length === 0 ? (
              <p className="border border-[#d5dfd1] bg-white p-4 text-sm text-[#718071]">
                No claims passed citation validation. The supplied passages
                may not contain enough evidence for a supported conclusion.
              </p>
            ) : (
              analysis.claims.map((claim, index) => {
                const assessment = getAssessmentPresentation(
                  claim.evidence_assessment_status === 'assessed'
                    ? claim.evidence_support_status
                    : undefined,
                )

                const AssessmentIcon = assessment.icon

                const isAssessed =
                  claim.evidence_assessment_status === 'assessed' &&
                  Boolean(claim.evidence_support_status)

                return (
                  <article
                    key={`${claim.category}-${index}`}
                    className="border border-[#d5dfd1] bg-white p-5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#60775b]">
                        {claim.category.replace('_', ' ')}
                      </span>

                      <span className="inline-flex items-center gap-1 border border-[#cbd8c7] bg-[#f5f8f2] px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#4f704a]">
                        <ShieldCheck size={11} />
                        Citation locator verified
                      </span>
                    </div>

                    <p className="mt-3 text-sm font-medium leading-6 text-[#2d402f]">
                      {claim.statement}
                    </p>

                    <p className="mt-2 text-xs leading-6 text-[#718071]">
                      {claim.reasoning}
                    </p>

                    <div className="mt-4 border-t border-[#e5e9e1] pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#788476]">
                          Semantic evidence assessment
                        </p>

                        <span
                          className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-[10px] font-semibold ${assessment.className}`}
                        >
                          <AssessmentIcon size={12} />
                          {assessment.label}
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-5 text-[#718071]">
                        {assessment.description}
                      </p>

                      {isAssessed && (
                        <div className="mt-3 border-l-2 border-[#cbd8c7] bg-[#f8faf6] px-3 py-3">
                          <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#71806f]">
                            Assessment rationale
                          </p>

                          <p className="mt-1.5 text-xs leading-6 text-[#526052]">
                            {claim.evidence_assessment_rationale}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center gap-3 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#788476]">
                            <span>
                              {getConfidencePresentation(
                                claim.evidence_assessment_confidence,
                              )}
                            </span>

                            <span>·</span>

                            <span>Model-assisted assessment</span>
                          </div>
                        </div>
                      )}

                      {!isAssessed && (
                        <p className="mt-2 text-[10px] text-[#899487]">
                          This claim has a valid passage reference, but its
                          scientific support has not been assessed.
                        </p>
                      )}
                    </div>

                    <div className="mt-4">
                      <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.12em] text-[#899487]">
                        Referenced source passages
                      </p>

                      <div className="flex flex-wrap gap-2">
                        {claim.evidence_passage_ids.map((id) => {
                          const passage = paper?.passages.find(
                            (item) => item.passage_id === id,
                          )

                          return (
                            <article
                              key={id}
                              className="w-full min-w-0 border border-[#d5dfd1] bg-[#f7f9f4] p-3"
                            >
                              <div className="mb-2 flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[10px] font-semibold text-[#52704e]">
                                  {id}
                                </span>
                                {passage?.section && (
                                  <span className="text-[10px] text-[#718071]">
                                    {passage.section}
                                  </span>
                                )}
                                {passage?.page && (
                                  <span className="text-[10px] text-[#718071]">
                                    Page {passage.page}
                                  </span>
                                )}
                              </div>
                              {passage ? (
                                <p className="whitespace-pre-wrap break-words text-xs leading-6 text-[#435044]">
                                  {passage.text}
                                </p>
                              ) : (
                                <p className="text-xs text-[#8b5148]">
                                  Source passage text is unavailable in this view. The citation locator is retained, but the evidence cannot be inspected here.
                                </p>
                              )}
                            </article>
                          )
                        })}
                      </div>
                    </div>
                  </article>
                )
              })
            )}
          </div>

          <p className="border-l-2 border-[#cbd8c7] pl-3 text-[10px] leading-5 text-[#899487]">
            Evidence assessments are model-assisted interpretations of the
            supplied passages. They are not independent scientific
            verification or a substitute for reviewing the original paper.
          </p>
        </div>
      )}
    </section>
  )
}
