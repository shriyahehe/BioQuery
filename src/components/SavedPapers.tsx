import { useEffect, useState } from 'react'
import {
  ExternalLink,
  FileText,
  Loader2,
  Trash2,
} from 'lucide-react'

import { getCurrentUser } from '../lib/auth'
import { supabase } from '../lib/supabase'

type SavedPaper = {
  id: string
  title: string
  authors: string | null
  journal: string | null
  publication_year: number | null
  pmid: string | null
  url: string | null
  created_at: string
  project_id: string | null
}

function SavedPapers() {
  const [papers, setPapers] = useState<SavedPaper[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [removingId, setRemovingId] = useState<string | null>(
    null,
  )

  async function loadSavedPapers() {
    setLoading(true)
    setError('')

    try {
      const user = await getCurrentUser()

      if (!user) {
        setError('Please sign in to view saved papers.')
        setPapers([])
        return
      }

      const { data, error: fetchError } = await supabase
        .from('saved_papers')
        .select(
          'id, title, authors, journal, publication_year, pmid, url, created_at, project_id',
        )
        .eq('user_id', user.id)
        .order('created_at', {
          ascending: false,
        })

      if (fetchError) {
        throw new Error(fetchError.message)
      }

      setPapers((data ?? []) as SavedPaper[])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load saved papers.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSavedPapers()
  }, [])

  async function handleRemovePaper(id: string) {
    setRemovingId(id)
    setError('')

    try {
      const user = await getCurrentUser()

      if (!user) {
        throw new Error(
          'You must be signed in to remove papers.',
        )
      }

      const { error: deleteError } = await supabase
        .from('saved_papers')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id)

      if (deleteError) {
        throw new Error(deleteError.message)
      }

      setPapers((current) =>
        current.filter((paper) => paper.id !== id),
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to remove paper.',
      )
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <section
      id="saved-papers"
      className="border-t border-[#d6e0d1] bg-[#fafbf7] px-5 py-16 md:px-8 md:py-20"
    >
      <div className="mx-auto max-w-[1200px]">
        {/* Heading */}
        <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#68806e]">
              Your library
            </p>

            <h2 className="font-serif text-[40px] leading-none tracking-[-0.04em] text-[#17301c] md:text-[52px]">
              Saved literature.
            </h2>

            <p className="mt-4 max-w-[600px] text-[14px] leading-6 text-[#617066]">
              Papers you have saved to your BioQuery
              research workspace.
            </p>
          </div>

          {!loading && (
            <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#829087]">
              {papers.length}{' '}
              {papers.length === 1 ? 'paper' : 'papers'}
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="mb-5 rounded-2xl border border-[#e2c9c4] bg-[#fbefed] px-5 py-4 text-[13px] leading-5 text-[#8a5148]">
            {error}
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center rounded-[24px] border border-[#d6e0d1] bg-[#f5f7f0] px-6 py-16">
            <div className="flex items-center gap-3 text-[12px] font-medium uppercase tracking-[0.16em] text-[#68806e]">
              <Loader2
                size={16}
                className="animate-spin"
              />
              Loading saved literature...
            </div>
          </div>
        )}

        {/* Empty state */}
        {!loading && papers.length === 0 && !error && (
          <div className="rounded-[24px] border border-dashed border-[#cbd8c8] bg-[#f5f7f0] px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#cbd8c8] bg-[#fafbf7] text-[#68806e]">
              <FileText size={20} />
            </div>

            <p className="mt-5 font-serif text-[26px] text-[#17301c]">
              Your library is empty.
            </p>

            <p className="mx-auto mt-2 max-w-[450px] text-[13px] leading-5 text-[#718076]">
              Search PubMed above and save papers to
              build your research library.
            </p>
          </div>
        )}

        {/* Papers */}
        {!loading && papers.length > 0 && (
          <div className="space-y-3">
            {papers.map((paper) => (
              <article
                key={paper.id}
                className="rounded-[24px] border border-[#d6e0d1] bg-[#f5f7f0] p-6 transition hover:border-[#b9cbb8]"
              >
                <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-3">
                      <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#68806e]">
                        Saved paper
                      </span>

                      {paper.pmid && (
                        <span className="text-[10px] uppercase tracking-[0.12em] text-[#9aa79d]">
                          PMID {paper.pmid}
                        </span>
                      )}
                    </div>

                    <h3 className="break-words font-serif text-[25px] leading-tight tracking-[-0.025em] text-[#17301c] [overflow-wrap:anywhere]">
                      {paper.title}
                    </h3>

                    {paper.authors && (
                      <p className="mt-3 text-[13px] leading-5 text-[#617066]">
                        {paper.authors}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-3 text-[11px] uppercase tracking-[0.1em] text-[#8a978d]">
                      {paper.journal && (
                        <span>{paper.journal}</span>
                      )}

                      {paper.publication_year && (
                        <span>
                          {paper.publication_year}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex shrink-0 items-center gap-2">
                    {paper.url && (
                      <a
                        href={paper.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 rounded-full border border-[#cbd8c8] px-4 py-2.5 text-[12px] font-semibold text-[#526358] transition hover:bg-[#eef3e9] hover:text-[#17301c]"
                      >
                        Open
                        <ExternalLink size={14} />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        handleRemovePaper(paper.id)
                      }
                      disabled={
                        removingId === paper.id
                      }
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e2c9c4] text-[#8a5148] transition hover:bg-[#fbefed] disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label={`Remove ${paper.title}`}
                    >
                      {removingId === paper.id ? (
                        <Loader2
                          size={15}
                          className="animate-spin"
                        />
                      ) : (
                        <Trash2 size={15} />
                      )}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export default SavedPapers