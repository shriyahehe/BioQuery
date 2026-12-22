import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ExternalLink,
  FileText,
  Loader2,
  Search,
  Bookmark,
  Check,
  X,
  Sparkles,
  Copy,
} from 'lucide-react'

import { searchPubMed, getPubMedPaper } from '../lib/pubmed'
import type {
  PubMedPaper,
  PubMedPaperDetails,
} from '../lib/pubmed'

import { supabase } from '../lib/supabase'
import { API_URL } from '../lib/apiConfig'
import { authenticatedApiFetch } from '../api'
import PaperEvidencePanel from './PaperEvidencePanel'

type Project = {
  id: string
  name: string
}

type AnalysisSection = {
  title: string
  content: string
}

type ResearchStarterGroup = {
  id: string
  label: string
  prompts: string[]
}

const starterGroups: ResearchStarterGroup[] = [
  { id: 'genes', label: 'Genes & proteins', prompts: ['BRCA1 DNA repair pathway', 'TP53 mutations and cancer', 'EGFR protein signaling'] },
  { id: 'diseases', label: 'Diseases', prompts: ['Alzheimer disease biomarkers', 'Type 2 diabetes gene expression', 'Breast cancer immunotherapy'] },
  { id: 'methods', label: 'Methods', prompts: ['CRISPR gene editing off-target effects', 'single-cell RNA sequencing', 'protein structure prediction'] },
  { id: 'pathways', label: 'Pathways', prompts: ['PI3K AKT signaling pathway', 'p53 apoptosis pathway', 'Wnt beta-catenin signaling'] },
]

type ResearchPlan = {
  research_question: string
  hypothesis: string
  objectives: string[]
  data_requirements: string[]
  methodology: string[]
  bioinformatics_approach: string[]
  expected_outcomes: string[]
  limitations: string[]
  next_steps: string[]
}

function cleanAnalysisText(text: string) {
  return text
}
function parseAnalysis(text: string): AnalysisSection[] {
  const cleanedText = cleanAnalysisText(text)

  const sectionNames = [
    'RESEARCH QUESTION',
    'KEY FINDINGS',
    'METHODS',
    'LIMITATIONS',
    'RESEARCH GAP',
    'WHY IT MATTERS',
    'RESEARCH DIRECTIONS',
  ]

  const escapedNames = sectionNames.map((name) =>
    name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  )

  const sectionRegex = new RegExp(
    `(?:^|\\n)\\s*(${escapedNames.join(
      '|',
    )})\\s*:?\\s*\\n?`,
    'gi',
  )

  const matches = [
    ...cleanedText.matchAll(sectionRegex),
  ]

  if (matches.length === 0) {
    return [
      {
        title: 'ANALYSIS',
        content: cleanedText,
      },
    ]
  }

  const sections: AnalysisSection[] = []

  matches.forEach((match, index) => {
    const title = match[1]

    if (!title) {
      return
    }

    const start = (match.index ?? 0) + match[0].length

    const end =
      index + 1 < matches.length
        ? matches[index + 1].index ?? cleanedText.length
        : cleanedText.length

    const content = cleanedText
      .slice(start, end)
      .trim()

    if (content) {
      sections.push({
        title: title.toUpperCase(),
        content,
      })
    }
  })

  return sections
}

export default function LiteratureSearch() {
  const [query, setQuery] = useState('')
  const [activeStarter, setActiveStarter] = useState('genes')
  const selectedStarter = starterGroups.find((group) => group.id === activeStarter) ?? starterGroups[0]
  const searchInputRef = useRef<HTMLInputElement>(null)
  const paperDialogRef = useRef<HTMLDivElement>(null)
  const paperCloseButtonRef = useRef<HTMLButtonElement>(null)
  const closeModalRef = useRef<() => void>(() => {})
  const analysisAbortControllerRef = useRef<AbortController | null>(null)
  const [copiedPaperId, setCopiedPaperId] = useState<string | null>(null)

  const [recentSearches, setRecentSearches] = useState<
    string[]
  >([])
  const [loadingSearchHistory, setLoadingSearchHistory] =
    useState(false)
  const [papers, setPapers] = useState<PubMedPaper[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [hasSearched, setHasSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [selectedPaper, setSelectedPaper] =
    useState<PubMedPaper | null>(null)

  const [paperDetails, setPaperDetails] =
    useState<PubMedPaperDetails | null>(null)

  const [loadingDetails, setLoadingDetails] =
    useState(false)

  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] =
    useState('')

  const [loadingProjects, setLoadingProjects] =
    useState(false)

  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState('')

  const [analyzing, setAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState('')
  const [analysisError, setAnalysisError] =
    useState('')

  const [researchPlanDirection, setResearchPlanDirection] =
    useState('')

  const [researchPlan, setResearchPlan] =
    useState<ResearchPlan | null>(null)

  const [researchPlanLoading, setResearchPlanLoading] =
    useState(false)

  const [researchPlanError, setResearchPlanError] =
    useState('')

  const [researchPlanSaving, setResearchPlanSaving] =
    useState(false)

  const [researchPlanSaved, setResearchPlanSaved] =
    useState(false)

  const [researchPlanSaveError, setResearchPlanSaveError] =
    useState('')

  useEffect(() => {
    loadProjects()
    loadSearchHistory()
  }, [])

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')) return
      event.preventDefault()
      searchInputRef.current?.focus()
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  async function loadProjects() {
    setLoadingProjects(true)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setLoadingProjects(false)
      return
    }

    const { data, error } = await supabase
      .from('research_projects')
      .select('id, name')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .order('created_at', {
        ascending: false,
      })

    if (!error && data) {
      setProjects(data)
    }

    setLoadingProjects(false)
  }

  async function loadSearchHistory() {
    setLoadingSearchHistory(true)

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        setRecentSearches([])
        return
      }

      const { data, error } = await supabase
        .from('search_history')
        .select('query, created_at')
        .eq('user_id', user.id)
        .eq('search_type', 'pubmed')
        .order('created_at', {
          ascending: false,
        })
        .limit(6)

      if (error) {
        throw new Error(error.message)
      }

      const uniqueQueries = Array.from(
        new Set(
          (data ?? []).map(
            (item) => item.query,
          ),
        ),
      )

      setRecentSearches(uniqueQueries)
    } catch (err) {
      console.error(
        'Unable to load search history:',
        err,
      )
    } finally {
      setLoadingSearchHistory(false)
    }
  }

  async function handleSearch() {
    const trimmedQuery = query.trim()

    if (!trimmedQuery) {
      return
    }

    setLoading(true)
    setHasSearched(true)
    setTotalCount(0)
    setError('')
    setPapers([])
    setSelectedPaper(null)
    setPaperDetails(null)
    setAnalysis('')
    setAnalysisError('')
    setResearchPlanDirection('')
    setResearchPlan(null)
    setResearchPlanLoading(false)
    setResearchPlanError('')
    setResearchPlanSaved(false)
    setResearchPlanSaveError('')
    setSaved(false)
    setSaveError('')

    try {
      const results = await searchPubMed(trimmedQuery)

      setPapers(results.papers)
      setTotalCount(results.count)

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (user) {
        await supabase
          .from('search_history')
          .insert({
            user_id: user.id,
            query: trimmedQuery,
            search_type: 'pubmed',
          })

        await loadSearchHistory()
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'PubMed search failed.',
      )
    } finally {
      setLoading(false)
    }
  }

  async function handleOpenPaper(
    paper: PubMedPaper,
  ) {
    setSelectedPaper(paper)
    setPaperDetails(null)
    setAnalysis('')
    setAnalysisError('')
    setResearchPlanDirection('')
    setResearchPlan(null)
    setResearchPlanLoading(false)
    setResearchPlanError('')
    setResearchPlanSaved(false)
    setResearchPlanSaveError('')
    setSaved(false)
    setSaveError('')
    setLoadingDetails(true)

    try {
      const details =
        await getPubMedPaper(paper.pmid)

      setPaperDetails(details)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to retrieve paper details.',
      )
    } finally {
      setLoadingDetails(false)
    }
  }

  function closeModal() {
    analysisAbortControllerRef.current?.abort()
    analysisAbortControllerRef.current = null
    setAnalyzing(false)
    setSelectedPaper(null)
    setPaperDetails(null)
    setAnalysis('')
    setAnalysisError('')
    setResearchPlanDirection('')
    setResearchPlan(null)
    setResearchPlanLoading(false)
    setResearchPlanError('')
    setResearchPlanSaved(false)
    setResearchPlanSaveError('')
    setSaved(false)
    setSaveError('')
  }

  closeModalRef.current = closeModal

  useEffect(() => {
    if (!selectedPaper) return

    const dialog = paperDialogRef.current
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    paperCloseButtonRef.current?.focus()

    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeModalRef.current()
        return
      }

      if (event.key !== 'Tab' || !dialog) return
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getAttribute('aria-hidden') !== 'true')

      if (!focusable.length) {
        event.preventDefault()
        dialog.focus()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!dialog.contains(document.activeElement)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleDialogKeyDown)
    return () => {
      document.removeEventListener('keydown', handleDialogKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [selectedPaper])

  async function handleAnalyzePaper() {
    if (!paperDetails) {
      return
    }

    const controller = new AbortController()
    analysisAbortControllerRef.current = controller
    setAnalyzing(true)
    setAnalysis('')
    setAnalysisError('')

    try {
      const response = await authenticatedApiFetch(
        `${API_URL}/api/ai/analyze-paper`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          signal: controller.signal,
          body: JSON.stringify({
            title: paperDetails.title,
            authors: paperDetails.authors,
            journal: paperDetails.journal,
            publication_year:
              paperDetails.publication_year,
            abstract: paperDetails.abstract,
          }),
        },
      )

      const data = (await response.json()) as {
        analysis?: string
        error?: string
      }

      if (!response.ok) {
        throw new Error(
          data.error || 'AI analysis failed.',
        )
      }

      setAnalysis(data.analysis || '')
    } catch (err) {
      if (!controller.signal.aborted) {
        setAnalysisError(
          err instanceof Error
            ? err.message
            : 'AI analysis failed.',
        )
      }
    } finally {
      if (analysisAbortControllerRef.current === controller) {
        analysisAbortControllerRef.current = null
        setAnalyzing(false)
      }
    }
  }

  async function handleGenerateResearchPlan(
    direction: string,
  ) {
    if (!paperDetails || !direction) {
      return
    }

    setResearchPlanDirection(direction)
    setResearchPlan(null)
    setResearchPlanError('')
    setResearchPlanSaved(false)
    setResearchPlanSaveError('')
    setResearchPlanLoading(true)

    try {
      const response = await authenticatedApiFetch(
        `${API_URL}/api/ai/research-plan`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(60000),
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: paperDetails.title,
            authors: paperDetails.authors,
            journal: paperDetails.journal,
            publication_year:
              paperDetails.publication_year,
            abstract: paperDetails.abstract,
            direction,
          }),
        },
      )

      const data = (await response.json()) as {
        researchPlan?: ResearchPlan
        error?: string
      }

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Research plan generation failed.',
        )
      }

      if (!data.researchPlan) {
        throw new Error(
          'Research plan was not returned.',
        )
      }

      setResearchPlan(data.researchPlan)
    } catch (err) {
      const timedOut =
        err instanceof DOMException &&
        (err.name === 'TimeoutError' || err.name === 'AbortError')

      setResearchPlanError(
        timedOut
          ? 'Research plan generation timed out. Please try again; the request did not finish within 60 seconds.'
          : err instanceof Error
            ? err.message
            : 'Research plan generation failed.',
      )
    } finally {
      setResearchPlanLoading(false)
    }
  }

  async function handleSaveResearchPlan() {
    if (!paperDetails || !researchPlan) {
      return
    }

    if (!selectedProjectId) {
      setResearchPlanSaveError(
        'Please select a research project first.',
      )
      return
    }

    setResearchPlanSaving(true)
    setResearchPlanSaveError('')

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        throw new Error(
          'You must be signed in to save a research plan.',
        )
      }

      const { data: existingPlan, error: existingPlanError } =
        await supabase
          .from('research_plans')
          .select('id')
          .eq('user_id', user.id)
          .eq('project_id', selectedProjectId)
          .eq('pmid', paperDetails.pmid)
          .eq('research_direction', researchPlanDirection)
          .maybeSingle()

      if (existingPlanError) {
        throw new Error(existingPlanError.message)
      }

      if (existingPlan) {
        setResearchPlanSaved(true)
        return
      }

      let savedPaperId: string | null = null

      const { data: savedPaper, error: savedPaperError } =
        await supabase
          .from('saved_papers')
          .select('id')
          .eq('user_id', user.id)
          .eq('project_id', selectedProjectId)
          .eq('pmid', paperDetails.pmid)
          .maybeSingle()

      if (savedPaperError) {
        throw new Error(savedPaperError.message)
      }

      savedPaperId = savedPaper?.id ?? null

      const { error } = await supabase
        .from('research_plans')
        .insert({
          user_id: user.id,
          project_id: selectedProjectId,
          paper_id: savedPaperId,
          pmid: paperDetails.pmid,
          paper_title: paperDetails.title,
          research_direction: researchPlanDirection,
          research_question: researchPlan.research_question,
          hypothesis: researchPlan.hypothesis,
          objectives: researchPlan.objectives,
          data_requirements: researchPlan.data_requirements,
          methodology: researchPlan.methodology,
          bioinformatics_approach:
            researchPlan.bioinformatics_approach,
          expected_outcomes: researchPlan.expected_outcomes,
          limitations: researchPlan.limitations,
          next_steps: researchPlan.next_steps,
        })

      if (error) {
        throw new Error(error.message)
      }

      setResearchPlanSaved(true)
    } catch (err) {
      setResearchPlanSaveError(
        err instanceof Error
          ? err.message
          : 'Unable to save research plan.',
      )
    } finally {
      setResearchPlanSaving(false)
    }
  }

  async function handleSavePaper() {
    if (!paperDetails) {
      return
    }

    if (!selectedProjectId) {
      setSaveError(
        'Please select a research project first.',
      )
      return
    }

    setSaving(true)
    setSaveError('')

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        throw new Error(
          'You must be signed in to save a paper.',
        )
      }

      // Avoid adding the same PubMed paper to the same project twice.
      // limit(1) keeps the lookup safe even if duplicates already exist.
      const { data: existingPaper, error: lookupError } =
        await supabase
          .from('saved_papers')
          .select('id')
          .eq('user_id', user.id)
          .eq('project_id', selectedProjectId)
          .eq('pmid', paperDetails.pmid)
          .limit(1)
          .maybeSingle()

      if (lookupError) {
        throw new Error(lookupError.message)
      }

      if (existingPaper) {
        setSaved(true)
        return
      }

      const { error } = await supabase
        .from('saved_papers')
        .insert({
          user_id: user.id,
          project_id: selectedProjectId,
          title: paperDetails.title,
          authors: paperDetails.authors,
          abstract: paperDetails.abstract,
          journal: paperDetails.journal,
          publication_year:
            paperDetails.publication_year
              ? Number(
                  paperDetails.publication_year,
                )
              : null,
          pmid: paperDetails.pmid,
          url: paperDetails.url,
        })

      if (error) {
        throw new Error(error.message)
      }

      setSaved(true)
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Unable to save paper.',
      )
    } finally {
      setSaving(false)
    }
  }

  function openPubMed() {
    if (!paperDetails) {
      return
    }

    window.open(
      paperDetails.url,
      '_blank',
      'noopener,noreferrer',
    )
  }

  const analysisSections = analysis
    ? parseAnalysis(analysis)
    : []

  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-16">
      {/* Header */}
      <div className="mb-10">
        <div className="mb-3 flex items-center gap-2 text-[#6f816d]">
          <FileText size={16} />

          <span className="text-[11px] font-semibold uppercase tracking-[0.2em]">
            Literature Discovery
          </span>
        </div>

        <h2 className="font-serif text-4xl tracking-[-0.03em] text-[#19321d]">
          Search the biomedical literature.
        </h2>

        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#647064]">
          Search PubMed, inspect papers, save useful
          research to your projects, and use BioQuery
          to understand the scientific context.
        </p>
      </div>

      {/* Primary literature search */}
      <form role="search" onSubmit={(event) => { event.preventDefault(); void handleSearch() }} className="bq-search-shell">
        <label htmlFor="bioquery-literature-search" className="sr-only">Search PubMed literature</label>
        <div className="bq-search-row">
          <div className="bq-search-field">
            <Search size={19} aria-hidden="true" />
            <input ref={searchInputRef} id="bioquery-literature-search" type="search" value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a gene, disease, protein, pathway, or research question"
              autoComplete="off" aria-describedby="bioquery-search-hint" />
            <kbd className="bq-shortcut" aria-hidden="true">/</kbd>
          </div>
          <button type="submit" disabled={loading || !query.trim()} className="bq-search-submit">
            {loading ? 'Searching…' : <><Search size={16} /> Search PubMed</>}
          </button>
        </div>
        <p id="bioquery-search-hint" className="bq-search-hint">Press Enter to search · Press / to focus</p>
      </form>
      <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Example searches">
        <span className="mr-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#71806f]">Try</span>
        {['BRCA1 DNA repair', 'CRISPR gene editing', 'Alzheimer disease biomarkers'].map((example) => (
          <button key={example} type="button" onClick={() => { setQuery(example); searchInputRef.current?.focus() }} className="bq-query-chip">{example}</button>
        ))}
      </div>

      {/* Recent searches */}
      {(loadingSearchHistory || recentSearches.length > 0) && (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#829087]">
              Recent searches
            </p>

            {loadingSearchHistory && (
              <Loader2
                size={13}
                className="animate-spin text-[#829087]"
              />
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {recentSearches.map((recentQuery) => (
              <button
                key={recentQuery}
                type="button"
                onClick={() => {
                  setQuery(recentQuery)

                  requestAnimationFrame(() => searchInputRef.current?.focus())
                }}
                className="border border-[#d5ddd1] bg-[#f5f7f0] px-3 py-2 text-[11px] text-[#526358] transition hover:border-[#9eb39b] hover:bg-[#eef3e9] hover:text-[#19321d]"
              >
                {recentQuery}
              </button>
            ))}
          </div>

          <p className="mt-2 text-[10px] text-[#9aa79d]">
            Click a search to reuse it, then press Search.
          </p>
        </div>
      )}

      {/* Interactive research starter explorer */}
      {!hasSearched && !loading && papers.length === 0 && !error && (
        <section className="bq-starter-explorer mt-8 overflow-hidden rounded-[24px] border" aria-label="Explore research topics">
          <div className="flex flex-col gap-2 border-b px-5 py-5 sm:flex-row sm:items-end sm:justify-between sm:px-7">
            <div>
              <p className="bq-eyebrow">RESEARCH STARTER</p>
              <h3 className="mt-2 font-serif text-2xl tracking-[-0.025em]">Not sure where to begin?</h3>
              <p className="mt-1 text-sm leading-6">Choose an area to explore, then add a suggested query to PubMed search.</p>
            </div>
            <span className="bq-starter-note text-[11px] uppercase tracking-[0.14em]">A starting point, not a recommendation</span>
          </div>
          <div className="grid gap-0 md:grid-cols-[220px_minmax(0,1fr)]">
            <div className="bq-starter-tabs flex gap-2 overflow-x-auto border-b p-3 md:flex-col md:border-b-0 md:border-r md:p-4" role="tablist" aria-label="Research areas">
              {starterGroups.map((group) => (
                <button key={group.id} type="button" role="tab" aria-selected={activeStarter === group.id}
                  aria-controls="bq-starter-prompts" onClick={() => setActiveStarter(group.id)}
                  className={`bq-starter-tab flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-[12px] font-medium transition ${activeStarter === group.id ? 'is-active' : ''}`}>
                  <span aria-hidden="true" className="bq-starter-dot" />
                  {group.label}
                </button>
              ))}
            </div>
            <div id="bq-starter-prompts" role="tabpanel" className="min-w-0 p-4 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.15em]">{selectedStarter.label}</p>
                <span className="bq-starter-note text-[11px]">Select a query to use it</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {selectedStarter.prompts.map((prompt) => (
                  <button key={prompt} type="button" onClick={() => {
                    setQuery(prompt)
                    searchInputRef.current?.focus()
                    document.getElementById('bioquery-literature-search')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                  }} className="bq-starter-prompt group flex min-h-[58px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-[13px] transition">
                    <span className="leading-5">{prompt}</span>
                    <span className="bq-starter-arrow shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true">↗</span>
                  </button>
                ))}
              </div>
              <p className="bq-starter-note mt-4 text-[11px] leading-5">Queries are editable. BioQuery searches PubMed only after you submit the search.</p>
            </div>
          </div>
        </section>
      )}

      {/* Error */}
      {error && (
        <div className="mt-6 flex flex-col gap-3 border border-[#e1c7c1] bg-[#fff8f6] px-5 py-4 text-sm text-[#8b5148]" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void handleSearch()} disabled={loading || !query.trim()} className="min-h-11 self-start rounded-md border border-[#d6b8b2] px-4 font-semibold hover:bg-[#f9eae7] disabled:opacity-50">Try search again</button>
        </div>
      )}

      {/* Results */}
      <div className="mt-10" aria-live="polite" aria-busy={loading}>
        {loading && (
          <div className="space-y-4 py-5" role="status" aria-live="polite" aria-label="Searching PubMed">
            <p className="text-sm text-[#526454]">Searching PubMed and preparing your results…</p>
            {[0, 1, 2].map((item) => <div key={item} className="bq-skeleton-card"><span className="bq-skeleton-line w-3/4" /><span className="bq-skeleton-line w-1/2" /><span className="bq-skeleton-line w-full" /></div>)}
          </div>
        )}

        {hasSearched && !loading && papers.length === 0 && !error && (
          <div className="bq-empty-state" aria-live="polite">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#cbd8c8] bg-[#f5f7f0] text-[#547653]"><Search size={18} /></div>
            <p className="font-serif text-xl text-[#354635]">{query.trim() ? 'No papers found for this search.' : 'Start with a research question.'}</p>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#526454]">{query.trim() ? 'Try a broader term, an alternative spelling, or a gene/protein symbol.' : 'Search PubMed by gene, disease, pathway, drug, biomarker, or biological process.'}</p>
            {query.trim() && <div className="mt-4 flex flex-wrap justify-center gap-2">{['BRCA1', 'CRISPR', 'Alzheimer disease'].map((term) => <button key={term} type="button" onClick={() => setQuery(term)} className="bq-query-chip">{term}</button>)}</div>}
          </div>
        )}

        {!loading && papers.length > 0 && (
          <div>
            <div className="mb-5 flex items-center justify-between border-b border-[#d8ded5] pb-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#71806f]">
                Showing {papers.length} of {totalCount.toLocaleString()} matching papers · Best Match
              </p>
            </div>

            <div className="divide-y divide-[#dce2da]">
              {papers.map((paper) => (
                <article
                  key={paper.pmid}
                  className="bq-result-card group py-6"
                >
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenPaper(paper)
                    }
                    className="w-full rounded-md text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#547653]"
                  >
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div className="max-w-4xl">
                        <h3 className="font-serif text-[19px] leading-7 text-[#243b27] transition group-hover:text-[#527151]">
                          {paper.title}
                        </h3>

                        <p className="mt-2 text-sm text-[#697469]">
                          {paper.authors ||
                            'Authors unavailable'}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] uppercase tracking-[0.1em] text-[#879084]">
                          {paper.journal && (
                            <span>
                              {paper.journal}
                            </span>
                          )}

                          {paper.publication_year && (
                            <span>
                              {paper.publication_year}
                            </span>
                          )}

                          <span>
                            PMID {paper.pmid}
                          </span>
                        </div>
                      </div>

                      <span className="flex shrink-0 items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#63745f]">
                        View paper
                        <ExternalLink
                          size={14}
                        />
                      </span>
                    </div>
                  </button>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-[#526454]">Source: PubMed · PMID {paper.pmid}</span>
                    <button type="button" onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(paper.title)
                        setCopiedPaperId(paper.pmid)
                        window.setTimeout(() => setCopiedPaperId(null), 1800)
                      } catch {
                        setError('Unable to copy this title. Check clipboard permissions and try again.')
                      }
                    }} className="bq-copy-action" aria-label={copiedPaperId === paper.pmid ? 'Title copied' : 'Copy paper title'}>
                      {copiedPaperId === paper.pmid ? <Check size={14} /> : <Copy size={14} />}
                      {copiedPaperId === paper.pmid ? 'Copied' : 'Copy title'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Paper Modal */}
      {selectedPaper && createPortal((
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#17251a]/45 p-4 backdrop-blur-[2px]">
          <div
            ref={paperDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="paper-dialog-title"
            tabIndex={-1}
            className="relative my-auto max-h-[92dvh] w-full max-w-4xl overflow-y-auto border border-[#d4ddd1] bg-[#fbfcf8] shadow-[0_25px_80px_rgba(20,40,25,0.2)]"
          >
            {/* Modal Header */}
            <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#d9dfd6] bg-[#fbfcf8]/95 px-6 py-5 backdrop-blur">
              <div className="pr-6">
                <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#71806f]">
                  PubMed • PMID {selectedPaper.pmid}
                </div>

                <h2 id="paper-dialog-title" className="font-serif text-2xl leading-8 text-[#1f3723]">
                  {selectedPaper.title}
                </h2>
              </div>

              <button
                ref={paperCloseButtonRef}
                type="button"
                onClick={closeModal}
                aria-label="Close paper"
                className="relative z-20 flex h-11 w-11 shrink-0 items-center justify-center border border-[#d6ded3] text-[#667265] transition hover:bg-[#eef2eb]"
              >
                <X size={17} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="px-6 py-7">
              {loadingDetails ? (
                <div className="flex items-center gap-3 py-16 text-sm text-[#6d796b]">
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                  Loading paper details...
                </div>
              ) : paperDetails ? (
                <>
                  {/* Metadata */}
                  <div className="grid gap-5 border-b border-[#d9dfd6] pb-7 md:grid-cols-3">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#899487]">
                        Authors
                      </div>

                      <p className="mt-2 text-sm leading-6 text-[#425043]">
                        {paperDetails.authors ||
                          'Not available'}
                      </p>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#899487]">
                        Journal
                      </div>

                      <p className="mt-2 text-sm leading-6 text-[#425043]">
                        {paperDetails.journal ||
                          'Not available'}
                      </p>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#899487]">
                        Publication
                      </div>

                      <p className="mt-2 text-sm leading-6 text-[#425043]">
                        {paperDetails.publication_year ||
                          'Not available'}
                      </p>
                    </div>
                  </div>

                  {/* Abstract */}
                  <div className="pt-7">
                    <div className="mb-3 flex items-center gap-2">
                      <span className="h-1.5 w-1.5 bg-[#6d8a69]" />

                      <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#647161]">
                        Abstract
                      </h3>
                    </div>

                    <p className="bq-paper-abstract whitespace-pre-line text-sm leading-7 text-[#465346]">
                      {paperDetails.abstract ||
                        'No abstract is available for this paper.'}
                    </p>
                  </div>

                  <PaperEvidencePanel
                    pmid={paperDetails.pmid}
                    title={paperDetails.title}
                  />

                  {/* Existing abstract-based AI Analysis */}
                  <div className="mt-10 border-t border-[#d9dfd6] pt-7">
                    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                      <div>
                        <div className="mb-2 flex items-center gap-2">
                          <Sparkles
                            size={15}
                            className="text-[#5f805b]"
                          />

                          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5f765d]">
                            BioQuery Intelligence
                          </span>
                        </div>

                        <h3 className="font-serif text-2xl text-[#243b27]">
                          Understand this paper.
                        </h3>

                        <p className="mt-2 max-w-xl text-sm leading-6 text-[#718071]">
                          Generate a structured research
                          analysis and identify potential
                          research directions.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleAnalyzePaper}
                        disabled={analyzing}
                        className="flex shrink-0 items-center justify-center gap-2 bg-[#294b2f] px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-[#1f3c25] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {analyzing ? (
                          <>
                            <Loader2
                              size={14}
                              className="animate-spin"
                            />
                            Analyzing...
                          </>
                        ) : (
                          <>
                            <Sparkles size={14} />
                            Analyze with BioQuery
                          </>
                        )}
                      </button>
                    </div>

                    {analysisError && (
                      <div className="mt-5 border border-[#e1c7c1] bg-[#fff8f6] px-5 py-4 text-sm text-[#8b5148]">
                        {analysisError}
                      </div>
                    )}

                    {analyzing && (
                      <div className="mt-6 border border-[#d7dfd4] bg-[#f6f8f3] px-5 py-5">
                        <div className="flex items-center gap-3">
                          <div className="h-2 w-2 animate-pulse rounded-full bg-[#718e6d]" />

                          <p className="text-sm text-[#627061]">
                            BioQuery is reading the
                            paper and extracting its
                            research context...
                          </p>
                        </div>
                      </div>
                    )}

                    {analysis && (
                      <div className="mt-7 space-y-5">
                        {analysisSections.map(
                          (section) => {
                            const isDirections =
                              section.title ===
                              'RESEARCH DIRECTIONS'

                            return (
                              <div
                                key={String(section.title)}
                                className={
                                  isDirections
                                    ? 'border border-[#bfd0ba] bg-[#f0f5ed] p-6'
                                    : 'border-t border-[#dce2d9] pt-5'
                                }
                              >
                                <div className="mb-3 flex items-center gap-2">
                                  {isDirections && (
                                    <Sparkles
                                      size={14}
                                      className="text-[#5e7d59]"
                                    />
                                  )}

                                  <h4
                                    className={`text-[11px] font-semibold uppercase tracking-[0.18em] ${
                                      isDirections
                                        ? 'text-[#4d7049]'
                                        : 'text-[#6a7768]'
                                    }`}
                                  >
                                    {section.title}
                                  </h4>
                                </div>

                                {isDirections ? (
                                  <div className="space-y-4">
                                    {section.content
                                      .split(/\n(?=\s*(?:\d+\.|•))/)
                                      .flatMap((chunk) =>
                                        chunk
                                          .split(/\n\s*\n+/)
                                          .map((item) => item.trim())
                                          .filter(Boolean),
                                      )
                                      .map((direction, index) => {
                                        const cleanedDirection =
                                          direction
                                            .replace(
                                              /^\s*(?:\d+\.|•)\s*/,
                                              '',
                                            )
                                            .trim()

                                        if (!cleanedDirection) {
                                          return null
                                        }

                                        const directionParts =
                                          cleanedDirection.match(
                                            /^([^:\n]{8,120}):\s*([\s\S]*)$/,
                                          )

                                        const directionTitle =
                                          directionParts?.[1]?.trim() ||
                                          `Research direction ${index + 1}`

                                        const directionDescription =
                                          directionParts?.[2]?.trim() ||
                                          cleanedDirection

                                        return (
                                          <div
                                            key={String(
                                              `${section.title}-direction-${index}`,
                                            )}
                                            className="border border-[#cbd8c7] bg-[#f8faf5] p-5"
                                          >
                                            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                                              <div className="min-w-0">
                                                <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#71836d]">
                                                  Direction{' '}
                                                  {String(
                                                    index + 1,
                                                  ).padStart(2, '0')}
                                                </div>

                                                <h5 className="font-serif text-lg leading-7 text-[#29452d]">
                                                  {directionTitle}
                                                </h5>

                                                <p className="mt-2 whitespace-pre-line text-sm leading-7 text-[#526052]">
                                                  {directionDescription}
                                                </p>
                                              </div>

                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleGenerateResearchPlan(
                                                    cleanedDirection,
                                                  )
                                                }
                                                disabled={
                                                  researchPlanLoading
                                                }
                                                className="flex shrink-0 items-center justify-center gap-2 border border-[#6f8b69] bg-white px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.13em] text-[#456242] transition hover:bg-[#e9f0e6] disabled:cursor-not-allowed disabled:opacity-60"
                                              >
                                                {researchPlanLoading &&
                                                researchPlanDirection ===
                                                  cleanedDirection ? (
                                                  <>
                                                    <Loader2
                                                      size={13}
                                                      className="animate-spin"
                                                    />
                                                    Building plan
                                                  </>
                                                ) : (
                                                  <>
                                                    <Sparkles
                                                      size={13}
                                                    />
                                                    Explore direction
                                                  </>
                                                )}
                                              </button>
                                            </div>
                                          </div>
                                        )
                                      })}
                                  </div>
                                ) : (
                                  <div className="whitespace-pre-line text-sm leading-7 text-[#435044]">
                                    {section.content}
                                  </div>
                                )}
                              </div>
                            )
                          },
                        )}
                      </div>
                    )}
                  </div>

                  {researchPlanError && (
                    <div className="mt-6 border border-[#e1c7c1] bg-[#fff8f6] px-5 py-4 text-sm text-[#8b5148]">
                      {researchPlanError}
                    </div>
                  )}

                  {researchPlanLoading && (
                    <div className="mt-6 border border-[#cbd8c7] bg-[#f3f7f0] p-6">
                      <div className="flex items-center gap-3">
                        <Loader2
                          size={17}
                          className="animate-spin text-[#5e7d59]"
                        />

                        <div>
                          <p className="text-sm font-medium text-[#385139]">
                            Building your research plan...
                          </p>

                          <p className="mt-1 text-xs leading-5 text-[#718071]">
                            BioQuery is turning this direction into a practical study plan.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {researchPlan && (
                    <div className="mt-7 border border-[#bfcfba] bg-[#f7faf4] p-6">
                      <div className="mb-6 border-b border-[#d5dfd1] pb-5">
                        <div className="mb-2 flex items-center gap-2">
                          <Sparkles
                            size={15}
                            className="text-[#5e7d59]"
                          />

                          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#5e775b]">
                            Proposed Research Plan
                          </span>
                        </div>

                        <h4 className="font-serif text-2xl leading-8 text-[#263f2a]">
                          {researchPlanDirection}
                        </h4>
                      </div>

                      <div className="space-y-6">
                        <div>
                          <h5 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6c7b69]">
                            Research Question
                          </h5>
                          <p className="mt-2 text-sm leading-7 text-[#435044]">
                            {cleanAnalysisText(
                              researchPlan.research_question,
                            )}
                          </p>
                        </div>

                        <div>
                          <h5 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6c7b69]">
                            Hypothesis
                          </h5>
                          <p className="mt-2 text-sm leading-7 text-[#435044]">
                            {cleanAnalysisText(
                              researchPlan.hypothesis,
                            )}
                          </p>
                        </div>

                        <div className="grid gap-6 md:grid-cols-2">
                          <div>
                            <h5 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6c7b69]">
                              Objectives
                            </h5>
                            <ul className="mt-3 space-y-2">
                              {researchPlan.objectives.map(
                                (item, index) => (
                                  <li
                                    key={String(
                                      `objective-${index}`,
                                    )}
                                    className="flex gap-3 text-sm leading-6 text-[#435044]"
                                  >
                                    <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-[#718d6d]" />
                                    <span>
                                      {cleanAnalysisText(item)}
                                    </span>
                                  </li>
                                ),
                              )}
                            </ul>
                          </div>

                          <div>
                            <h5 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6c7b69]">
                              Data Requirements
                            </h5>
                            <ul className="mt-3 space-y-2">
                              {researchPlan.data_requirements.map(
                                (item, index) => (
                                  <li
                                    key={String(
                                      `data-${index}`,
                                    )}
                                    className="flex gap-3 text-sm leading-6 text-[#435044]"
                                  >
                                    <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-[#718d6d]" />
                                    <span>
                                      {cleanAnalysisText(item)}
                                    </span>
                                  </li>
                                ),
                              )}
                            </ul>
                          </div>
                        </div>

                        <div>
                          <h5 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6c7b69]">
                            Proposed Methodology
                          </h5>
                          <ol className="mt-3 space-y-3">
                            {researchPlan.methodology.map(
                              (item, index) => (
                                <li
                                  key={String(
                                    `method-${index}`,
                                  )}
                                  className="flex gap-3 text-sm leading-6 text-[#435044]"
                                >
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#c6d3c2] text-[10px] font-semibold text-[#587153]">
                                    {index + 1}
                                  </span>
                                  <span>
                                    {cleanAnalysisText(item)}
                                  </span>
                                </li>
                              ),
                            )}
                          </ol>
                        </div>

                        <div>
                          <h5 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6c7b69]">
                            Bioinformatics Approach
                          </h5>
                          <ul className="mt-3 space-y-2">
                            {researchPlan.bioinformatics_approach.map(
                              (item, index) => (
                                <li
                                  key={String(
                                    `bioinformatics-${index}`,
                                  )}
                                  className="flex gap-3 text-sm leading-6 text-[#435044]"
                                >
                                  <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-[#718d6d]" />
                                  <span>
                                    {cleanAnalysisText(item)}
                                  </span>
                                </li>
                              ),
                            )}
                          </ul>
                        </div>

                        <div className="grid gap-6 md:grid-cols-2">
                          <div>
                            <h5 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6c7b69]">
                              Expected Outcomes
                            </h5>
                            <ul className="mt-3 space-y-2">
                              {researchPlan.expected_outcomes.map(
                                (item, index) => (
                                  <li
                                    key={String(
                                      `outcome-${index}`,
                                    )}
                                    className="flex gap-3 text-sm leading-6 text-[#435044]"
                                  >
                                    <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-[#718d6d]" />
                                    <span>
                                      {cleanAnalysisText(item)}
                                    </span>
                                  </li>
                                ),
                              )}
                            </ul>
                          </div>

                          <div>
                            <h5 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6c7b69]">
                              Potential Limitations
                            </h5>
                            <ul className="mt-3 space-y-2">
                              {researchPlan.limitations.map(
                                (item, index) => (
                                  <li
                                    key={String(
                                      `limitation-${index}`,
                                    )}
                                    className="flex gap-3 text-sm leading-6 text-[#435044]"
                                  >
                                    <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-[#718d6d]" />
                                    <span>
                                      {cleanAnalysisText(item)}
                                    </span>
                                  </li>
                                ),
                              )}
                            </ul>
                          </div>
                        </div>

                        <div className="border-t border-[#d5dfd1] pt-5">
                          <h5 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5d7659]">
                            Practical Next Steps
                          </h5>
                          <ol className="mt-3 space-y-3">
                            {researchPlan.next_steps.map(
                              (item, index) => (
                                <li
                                  key={String(
                                    `next-step-${index}`,
                                  )}
                                  className="flex gap-3 text-sm leading-6 text-[#435044]"
                                >
                                  <span className="font-serif text-base text-[#688163]">
                                    {index + 1}.
                                  </span>
                                  <span>
                                    {cleanAnalysisText(item)}
                                  </span>
                                </li>
                              ),
                            )}
                          </ol>
                        </div>
                      </div>
                    </div>
                  )}

                  {researchPlan && (
                    <div className="mt-6 border border-[#cbd8c7] bg-[#fbfcf8] p-5">
                      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <Bookmark
                              size={14}
                              className="text-[#63745f]"
                            />

                            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#647161]">
                              Keep this research plan
                            </p>
                          </div>

                          <p className="mt-1 text-xs leading-5 text-[#748074]">
                            Save this plan to an active research project so you can return to it later.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={handleSaveResearchPlan}
                          disabled={
                            researchPlanSaving ||
                            researchPlanSaved ||
                            !selectedProjectId
                          }
                          className="flex h-10 shrink-0 items-center justify-center gap-2 bg-[#294b2f] px-5 text-[10px] font-semibold uppercase tracking-[0.13em] text-white transition hover:bg-[#1f3c25] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {researchPlanSaving ? (
                            <>
                              <Loader2
                                size={13}
                                className="animate-spin"
                              />
                              Saving plan
                            </>
                          ) : researchPlanSaved ? (
                            <>
                              <Check size={13} />
                              Plan saved
                            </>
                          ) : (
                            <>
                              <Bookmark size={13} />
                              Save Research Plan
                            </>
                          )}
                        </button>
                      </div>

                      {!selectedProjectId && (
                        <p className="mt-3 text-xs text-[#8a7560]">
                          Select a research project below to save this plan.
                        </p>
                      )}

                      {researchPlanSaveError && (
                        <p className="mt-3 text-xs text-[#9a5b50]">
                          {researchPlanSaveError}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Save Section */}
                  <div className="mt-10 border-t border-[#d9dfd6] pt-7">
                    <div className="mb-4">
                      <div className="mb-1 flex items-center gap-2">
                        <Bookmark
                          size={15}
                          className="text-[#63745f]"
                        />

                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#647161]">
                          Save to research
                        </h3>
                      </div>

                      <p className="text-sm text-[#748074]">
                        Add this paper to one of your active research projects.
                        The selected project can also store generated research plans.
                      </p>
                    </div>

                    <div className="flex flex-col gap-3 md:flex-row">
                      <div className="min-w-0 flex-1">
                        <label htmlFor="paper-project-select" className="mb-1 block text-xs font-medium text-[#526358]">
                          Research project
                        </label>
                        <select
                          id="paper-project-select"
                          value={selectedProjectId}
                          onChange={(event) =>
                            setSelectedProjectId(
                              event.target.value,
                            )
                          }
                          disabled={loadingProjects || saved}
                          className="h-11 w-full border border-[#d5ddd2] bg-white px-3 text-sm text-[#344334] outline-none focus:border-[#7d9878] disabled:opacity-60"
                        >
                        <option value="">
                          {loadingProjects
                            ? 'Loading projects...'
                            : 'Select a research project'}
                        </option>

                        {projects.map((project) => (
                          <option
                            key={project.id}
                            value={project.id}
                          >
                            {project.name}
                          </option>
                        ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={handleSavePaper}
                        disabled={
                          saving ||
                          saved ||
                          !selectedProjectId
                        }
                        className="flex h-11 items-center justify-center gap-2 bg-[#e7eee3] px-5 text-[11px] font-semibold uppercase tracking-[0.13em] text-[#355036] transition hover:bg-[#dce8d8] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {saving ? (
                          <>
                            <Loader2
                              size={14}
                              className="animate-spin"
                            />
                            Saving
                          </>
                        ) : saved ? (
                          <>
                            <Check size={14} />
                            Saved
                          </>
                        ) : (
                          <>
                            <Bookmark size={14} />
                            Save Paper
                          </>
                        )}
                      </button>
                    </div>

                    {saveError && (
                      <p className="mt-3 text-xs text-[#9a5b50]">
                        {saveError}
                      </p>
                    )}
                  </div>

                  {/* PubMed Button */}
                  <div className="mt-7 flex justify-end border-t border-[#d9dfd6] pt-6">
                    <button
                      type="button"
                      onClick={openPubMed}
                      className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.13em] text-[#526550] transition hover:text-[#294b2f]"
                    >
                      Open original PubMed record
                      <ExternalLink size={14} />
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ), document.body)}
    </section>
  )
}