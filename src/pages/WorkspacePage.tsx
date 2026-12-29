import { useEffect, useState } from 'react'
import { ArrowLeft, LogOut } from 'lucide-react'

import LiteratureSearch from '../components/LiteratureSearch'
import TrendsPanel from '../components/TrendsPanel'
import ResearchOverview from '../components/ResearchOverview'
import ResearchWorkspace from '../components/ResearchWorkspace'
import SavedPapers from '../components/SavedPapers'
import ProteinAnalysisPanel from '../components/ProteinAnalysisPanel'
import DatasetLibrary from '../components/DatasetLibrary'

import { getCurrentUser, signOut } from '../lib/auth'
import ThemeToggle from '../components/ThemeToggle'
import LoadingSkeleton from '../components/LoadingSkeleton'

function WorkspacePage() {
  const [userName, setUserName] = useState('Researcher')
  const [loading, setLoading] = useState(true)
  const [authRequired, setAuthRequired] = useState(false)
  const [authCheckFailed, setAuthCheckFailed] = useState(false)

  useEffect(() => {
    async function loadUser() {
      try {
        const user = await getCurrentUser()

        if (!user) {
          setAuthRequired(true)
          return
        }

        setUserName(
          user.user_metadata?.full_name ||
            user.email?.split('@')[0] ||
            'Researcher',
        )
      } catch {
        setAuthCheckFailed(true)
      } finally {
        setLoading(false)
      }
    }

    loadUser()
  }, [])

  async function handleSignOut() {
    try {
      await signOut()
      window.location.href = '/'
    } catch (error) {
      console.error('Sign out failed:', error)
    }
  }

  if (authCheckFailed) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7f0] px-6 text-center">
        <div className="max-w-md">
          <h1 className="font-serif text-3xl text-[#17301c]">Workspace unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-[#617066]">We couldn’t verify your session. Check your connection and try again.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-6 rounded-full bg-[#17301c] px-6 py-3 text-sm font-semibold text-white">Try again</button>
        </div>
      </main>
    )
  }

  if (authRequired) {
    window.location.replace('/?auth=signin&next=%2Fworkspace')
    return null
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f5f7f0] px-5 py-6 md:px-8" aria-busy="true">
        <div className="mx-auto max-w-[1280px]">
          <div className="mb-8 flex items-center gap-3" aria-hidden="true">
            <span className="bq-skeleton-line h-10 w-7 rounded" />
            <span className="bq-skeleton-line h-4 w-28" />
          </div>
          <LoadingSkeleton label="Loading workspace" rows={4} />
        </div>
      </main>
    )
  }

  return (
    <div className="min-h-screen bg-[#f5f7f0]">
      {/* TOP NAVIGATION */}
      <header className="sticky top-0 z-50 border-b border-[#d6e0d1] bg-[#fafbf7]">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between px-5 py-4 md:px-8">
          <button
            type="button"
            onClick={() => {
              window.location.href = '/'
            }}
            className="flex items-center gap-3"
          >
            <img src="/bioquery-logo.webp" alt="BioQuery logo" className="h-10 w-7 object-contain" />

            <span className="text-[18px] font-semibold tracking-[-0.03em] text-[#17301c]">
              BioQuery
            </span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <div className="hidden text-right sm:block">
              <p className="text-[12px] font-semibold text-[#17301c]">
                {userName}
              </p>

              <p className="text-[10px] uppercase tracking-[0.14em] text-[#829087]">
                Researcher
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                window.location.href = '/'
              }}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d6e0d1] text-[#617066] transition hover:bg-[#eef3e9] hover:text-[#17301c]"
              aria-label="Back to home"
            >
              <ArrowLeft size={16} />
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center gap-2 rounded-full border border-[#d6e0d1] px-4 py-2.5 text-[12px] font-semibold text-[#526358] transition hover:bg-[#eef3e9] hover:text-[#17301c]"
            >
              <LogOut size={15} />

              <span className="hidden sm:inline">
                Sign out
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* LITERATURE SEARCH */}
      <div className="relative z-10">
        <LiteratureSearch />
      </div>

      {/* RESEARCH INTELLIGENCE */}
      <div className="relative z-0">
        <TrendsPanel />
      </div>

      {/* RESEARCH OVERVIEW */}
      <div className="relative z-0">
        <ResearchOverview />
      </div>

      {/* BIOLOGICAL DATASETS */}
      <div className="relative z-0">
        <DatasetLibrary />
      </div>

      {/* PROTEIN SEQUENCE ANALYSIS */}
      <div className="relative z-0">
        <ProteinAnalysisPanel />
      </div>

      {/* RESEARCH PROJECTS */}
      <div className="relative z-0">
        <ResearchWorkspace />

        <SavedPapers />
      </div>
    </div>
  )
}

export default WorkspacePage