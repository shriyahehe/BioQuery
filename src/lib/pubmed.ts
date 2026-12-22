export type PubMedPaper = {
  pmid: string
  title: string
  authors: string | null
  journal: string | null
  publication_year: string | null
  url: string
}

export type PubMedPaperDetails = PubMedPaper & {
  abstract: string | null
}

export type PubMedSearchResults = {
  count: number
  papers: PubMedPaper[]
}

type PubMedPaperDetailsResponse =
  PubMedPaperDetails | {
    error?: string
  }

import { API_URL } from './apiConfig'

export async function searchPubMed(
  query: string,
): Promise<PubMedSearchResults> {
  const response = await fetch(
    `${API_URL}/api/pubmed/search?q=${encodeURIComponent(query)}`,
  )

  const data = (await response.json()) as
    | PubMedSearchResults
    | { error?: string }

  if (!response.ok) {
    throw new Error(
      'error' in data && data.error
        ? data.error
        : 'PubMed search failed.',
    )
  }

  return 'papers' in data
    ? { count: data.count, papers: data.papers }
    : { count: 0, papers: [] }
}

export async function getPubMedPaper(
  pmid: string,
): Promise<PubMedPaperDetails> {
  const response = await fetch(
    `${API_URL}/api/pubmed/paper/${encodeURIComponent(pmid)}`,
  )

  const data =
    (await response.json()) as PubMedPaperDetailsResponse

  if (!response.ok) {
    throw new Error(
      'error' in data && data.error
        ? data.error
        : 'Unable to retrieve PubMed paper.',
    )
  }

  return data as PubMedPaperDetails
}