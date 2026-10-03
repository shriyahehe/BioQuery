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

type PubMedResponse = {
  count: number
  papers: PubMedPaper[]
}

type PubMedPaperDetailsResponse =
  PubMedPaperDetails | {
    error?: string
  }

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export async function searchPubMed(
  query: string,
): Promise<PubMedPaper[]> {
  const response = await fetch(
    `${API_URL}/api/pubmed/search?q=${encodeURIComponent(query)}`,
  )

  const data = (await response.json()) as
    | PubMedResponse
    | { error?: string }

  if (!response.ok) {
    throw new Error(
      'error' in data && data.error
        ? data.error
        : 'PubMed search failed.',
    )
  }

  return 'papers' in data ? data.papers : []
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