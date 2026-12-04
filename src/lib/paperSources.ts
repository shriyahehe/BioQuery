import { API_URL } from './apiConfig'
import { authenticatedApiFetch } from '../api'

export type SourcePassage = {
  passage_id: string
  section: string
  page?: number
  text: string
}

export type IngestedPaper = {
  source_type: 'pmc_full_text' | 'uploaded_pdf'
  source_id: string | null
  pmid?: string | null
  pmcid?: string | null
  filename?: string
  title: string
  journal?: string | null
  publication_year?: string | null
  abstract?: string | null
  passages: SourcePassage[]
  passage_count: number
  truncated: boolean
  source_url?: string
}

type ApiError = { error?: string; detail?: string }

async function readIngestedPaper(response: Response): Promise<IngestedPaper> {
  const data = (await response.json()) as IngestedPaper & ApiError
  if (!response.ok) {
    throw new Error(data.error || data.detail || 'Unable to ingest this paper.')
  }
  return data
}

/** Retrieve open full text from PMC for a PubMed PMID, if a linked article exists. */
export async function getPmcFullText(pmid: string): Promise<IngestedPaper> {
  const response = await fetch(
    `${API_URL}/api/pubmed/full-text/${encodeURIComponent(pmid)}`,
  )
  return readIngestedPaper(response)
}

/** Upload a text-based PDF; extracted passages retain their original page numbers. */
export async function uploadPaperPdf(file: File): Promise<IngestedPaper> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await authenticatedApiFetch(`${API_URL}/api/papers/upload-pdf`, {
    method: 'POST',
    body: formData,
  })
  return readIngestedPaper(response)
}
