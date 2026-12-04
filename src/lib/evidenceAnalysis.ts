
import { API_URL } from './apiConfig'
import { authenticatedApiFetch } from '../api'

export type EvidencePassage = {
  passage_id: string
  section: string
  text: string
  page?: number | null
}

export type EvidenceAnalysisRequest = {
  title: string
  source_type: string
  source_id?: string | null
  source_url?: string | null
  passages: EvidencePassage[]
}

export type EvidenceSupportStatus =
  | 'supported'
  | 'partially_supported'
  | 'contradicted'
  | 'insufficient_evidence'

export type EvidenceAssessmentStatus =
  | 'assessed'
  | 'not_assessed'

export type EvidenceConfidence =
  | 'low'
  | 'medium'
  | 'high'

export type EvidenceClaim = {
  category: 'finding' | 'limitation' | 'research_gap' | 'interpretation'
  statement: string
  evidence_passage_ids: string[]
  reasoning: string

  // Citation locator validation is independent of semantic assessment.
  citation_status: 'locator_verified'

  // Semantic assessment fields are absent when assessment has not completed.
  evidence_assessment_status: EvidenceAssessmentStatus
  evidence_support_status?: EvidenceSupportStatus
  evidence_assessment_rationale?: string
  evidence_assessment_confidence?: EvidenceConfidence
  evidence_assessment_method?: 'model_assisted'
}

export type EvidenceAnalysis = {
  overall_summary: string
  research_question: string
  methods_summary: string
  claims: EvidenceClaim[]
  citation_validation: {
    valid_passage_ids: string[]
    accepted_claims: number
    rejected_claims: number
    status: 'complete' | 'partial'
  }
  source: {
    source_type: string
    source_id: string | null
    title: string
    source_url: string | null
    passage_count: number
  }
}

export async function analyzePaperEvidence(
  request: EvidenceAnalysisRequest,
): Promise<EvidenceAnalysis> {
  const response = await authenticatedApiFetch(`${API_URL}/api/ai/analyze-evidence`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(90000),
  })

  const data = (await response.json()) as EvidenceAnalysis | {
    error?: string
    detail?: string | Array<{ msg?: string }>
  }

  if (!response.ok) {
    const apiError = data as {
      error?: string
      detail?: string | Array<{ msg?: string }>
    }
    const detail = Array.isArray(apiError.detail)
      ? apiError.detail.map((item) => item.msg).filter(Boolean).join('; ')
      : apiError.detail

    throw new Error(
      apiError.error || detail || 'Evidence-grounded analysis failed.',
    )
  }

  return data as EvidenceAnalysis
}
