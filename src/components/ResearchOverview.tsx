import { useEffect, useState } from 'react'
import {
  BookOpen,
  ClipboardList,
  FolderOpen,
  Loader2,
  ArrowUpRight,
} from 'lucide-react'

import { supabase } from '../lib/supabase'

type OverviewStats = {
  projects: number
  papers: number
  plans: number
}

type RecentPlan = {
  id: string
  paper_title: string
  research_direction: string
  created_at: string
}

function ResearchOverview() {
  const [stats, setStats] = useState<OverviewStats>({
    projects: 0,
    papers: 0,
    plans: 0,
  })

  const [recentPlans, setRecentPlans] = useState<
    RecentPlan[]
  >([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadOverview() {
      setLoading(true)
      setError('')

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
          throw new Error(
            'You must be signed in to view your research overview.',
          )
        }

        const [
          projectsResult,
          papersResult,
          plansResult,
          recentPlansResult,
        ] = await Promise.all([
          supabase
            .from('research_projects')
            .select('id', {
              count: 'exact',
              head: true,
            })
            .eq('user_id', user.id),

          supabase
            .from('saved_papers')
            .select('id', {
              count: 'exact',
              head: true,
            })
            .eq('user_id', user.id),

          supabase
            .from('research_plans')
            .select('id', {
              count: 'exact',
              head: true,
            })
            .eq('user_id', user.id),

          supabase
            .from('research_plans')
            .select(
              'id, paper_title, research_direction, created_at',
            )
            .eq('user_id', user.id)
            .order('created_at', {
              ascending: false,
            })
            .limit(3),
        ])

        if (projectsResult.error) {
          throw new Error(projectsResult.error.message)
        }

        if (papersResult.error) {
          throw new Error(papersResult.error.message)
        }

        if (plansResult.error) {
          throw new Error(plansResult.error.message)
        }

        if (recentPlansResult.error) {
          throw new Error(
            recentPlansResult.error.message,
          )
        }

        setStats({
          projects: projectsResult.count ?? 0,
          papers: papersResult.count ?? 0,
          plans: plansResult.count ?? 0,
        })

        setRecentPlans(
          (recentPlansResult.data ??
            []) as RecentPlan[],
        )
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load research overview.',
        )
      } finally {
        setLoading(false)
      }
    }

    loadOverview()
  }, [])

  function scrollToSection(id: string) {
    document
      .getElementById(id)
      ?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
  }

  function openResearchPlan(planId: string) {
    window.location.hash = `plan-${planId}`

    document
      .getElementById('workspace')
      ?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
  }

  if (loading) {
    return (
      <section className="border-b border-[#d6e0d1] bg-[#fafbf7] px-5 py-10 md:px-8">
        <div className="mx-auto flex max-w-[1200px] items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-[#68806e]">
          <Loader2
            size={14}
            className="animate-spin"
          />
          Loading research overview...
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="border-b border-[#d6e0d1] bg-[#fafbf7] px-5 py-10 md:px-8">
        <div className="mx-auto max-w-[1200px]">
          <div className="border border-[#e2c9c4] bg-[#fbefed] px-4 py-3 text-[12px] text-[#8a5148]">
            {error}
          </div>
        </div>
      </section>
    )
  }

  const statCards = [
    {
      label: 'Projects',
      value: stats.projects,
      icon: FolderOpen,
      target: 'workspace',
    },
    {
      label: 'Saved papers',
      value: stats.papers,
      icon: BookOpen,
      target: 'saved-papers',
    },
    {
      label: 'Research plans',
      value: stats.plans,
      icon: ClipboardList,
      target: 'workspace',
    },
  ]

  return (
    <section className="border-b border-[#d6e0d1] bg-[#fafbf7] px-5 py-10 md:px-8 md:py-12">
      <div className="mx-auto max-w-[1200px]">
        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          {/* Overview */}
          <div>
            <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.22em] text-[#68806e]">
              Research overview
            </p>

            <h2 className="font-serif text-[32px] leading-none tracking-[-0.04em] text-[#17301c] md:text-[40px]">
              Your research,
              <br />
              at a glance.
            </h2>

            <p className="mt-3 max-w-[430px] text-[13px] leading-5 text-[#718076]">
              A quick view of the literature and
              research directions you've collected
              across BioQuery.
            </p>

            <div className="mt-6 grid grid-cols-3 gap-3">
              {statCards.map((stat) => {
                const Icon = stat.icon

                return (
                  <button
                    key={stat.label}
                    type="button"
                    onClick={() =>
                      scrollToSection(stat.target)
                    }
                    className="group border border-[#d6e0d1] bg-[#f5f7f0] p-4 text-left transition hover:-translate-y-0.5 hover:border-[#9eb39b] hover:bg-[#eef3e9]"
                  >
                    <div className="flex items-start justify-between">
                      <Icon
                        size={16}
                        className="text-[#68806e]"
                      />

                      <ArrowUpRight
                        size={13}
                        className="text-[#9aa79d] transition group-hover:text-[#17301c]"
                      />
                    </div>

                    <p className="mt-4 font-serif text-[27px] leading-none text-[#17301c]">
                      {stat.value}
                    </p>

                    <p className="mt-2 text-[9px] font-medium uppercase tracking-[0.12em] text-[#829087]">
                      {stat.label}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Recent plans */}
          <div>
            <div className="mb-4 flex items-end justify-between">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#68806e]">
                  Recent research
                </p>

                <h3 className="mt-1 font-serif text-[23px] text-[#17301c]">
                  Latest saved directions
                </h3>
              </div>
            </div>

            {recentPlans.length === 0 ? (
              <div className="border border-dashed border-[#cbd8c8] bg-[#f5f7f0] px-5 py-10">
                <p className="font-serif text-[21px] text-[#17301c]">
                  No research plans yet.
                </p>

                <p className="mt-2 text-[12px] leading-5 text-[#718076]">
                  Analyze a paper and save a research
                  direction to start building your
                  research roadmap.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentPlans.map((plan, index) => (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() =>
                      openResearchPlan(plan.id)
                    }
                    className="group block w-full border border-[#d6e0d1] bg-[#f5f7f0] p-4 text-left transition hover:border-[#b9c9b5] hover:bg-[#eef3e9]"
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#cbd8c8] text-[10px] font-semibold text-[#68806e]">
                        0{index + 1}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#68806e]">
                          Research direction
                        </p>

                        <h4 className="mt-1 line-clamp-2 font-serif text-[18px] leading-tight text-[#17301c]">
                          {plan.research_direction}
                        </h4>

                        <p className="mt-1 truncate text-[11px] text-[#829087]">
                          {plan.paper_title}
                        </p>
                      </div>

                      <ArrowUpRight
                        size={15}
                        className="mt-1 shrink-0 text-[#9aa79d] transition group-hover:text-[#17301c]"
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

export default ResearchOverview