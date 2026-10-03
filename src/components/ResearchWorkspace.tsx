import { useEffect, useState } from 'react'
import {
  Archive,
  ArrowUpRight,
  ExternalLink,
  FolderPlus,
  Loader2,
  ArrowRightLeft,
  Plus,
  RotateCcw,
} from 'lucide-react'

import { supabase } from '../lib/supabase'
import {
  deleteResearchPlan,
  getAllResearchPlans,
  type ResearchPlanRecord,
} from '../lib/researchPlans'

type ResearchProject = {
  id: string
  name: string
  description: string | null
  status: 'active' | 'archived'
  created_at: string
  updated_at: string
}

type SavedPaper = {
  id: string
  project_id: string | null
  title: string
  authors: string | null
  journal: string | null
  publication_year: number | null
  pmid: string | null
  url: string | null
}

function ResearchWorkspace() {
  const [projectName, setProjectName] = useState('')
  const [description, setDescription] = useState('')

  const [projects, setProjects] = useState<
    ResearchProject[]
  >([])

  const [savedPapers, setSavedPapers] = useState<
    SavedPaper[]
  >([])

  const [loadingProjects, setLoadingProjects] =
    useState(true)

  const [loadingPapers, setLoadingPapers] =
    useState(true)

  const [researchPlans, setResearchPlans] = useState<
    ResearchPlanRecord[]
  >([])

  const [loadingPlans, setLoadingPlans] = useState(true)
  const [deletingPlanId, setDeletingPlanId] = useState('')
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null)
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [updatingProjectId, setUpdatingProjectId] = useState('')

  const [movingPaperId, setMovingPaperId] = useState('')
  const [moveTargetProjectId, setMoveTargetProjectId] = useState('')
  const [movingPaper, setMovingPaper] = useState(false)

  const [creating, setCreating] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function loadProjects() {
    setLoadingProjects(true)

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        setProjects([])
        return
      }

      const { data, error: fetchError } =
        await supabase
          .from('research_projects')
          .select(
            'id, name, description, status, created_at, updated_at',
          )
          .eq('user_id', user.id)
          .order('created_at', {
            ascending: false,
          })

      if (fetchError) {
        throw new Error(fetchError.message)
      }

      setProjects(
        (data ?? []) as ResearchProject[],
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load research projects.',
      )
    } finally {
      setLoadingProjects(false)
    }
  }

  async function loadSavedPapers() {
    setLoadingPapers(true)

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        setSavedPapers([])
        return
      }

      const { data, error: fetchError } =
        await supabase
          .from('saved_papers')
          .select(
            'id, project_id, title, authors, journal, publication_year, pmid, url',
          )
          .eq('user_id', user.id)
          .order('created_at', {
            ascending: false,
          })

      if (fetchError) {
        throw new Error(fetchError.message)
      }

      setSavedPapers(
        (data ?? []) as SavedPaper[],
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load saved papers.',
      )
    } finally {
      setLoadingPapers(false)
    }
  }

  async function loadResearchPlans() {
    setLoadingPlans(true)

    try {
      const plans = await getAllResearchPlans()
      setResearchPlans(plans)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load research plans.',
      )
    } finally {
      setLoadingPlans(false)
    }
  }

  useEffect(() => {
    loadProjects()
    loadSavedPapers()
    loadResearchPlans()
  }, [])

  // Open a saved research plan directly from a #plan-<id> URL.
  // This also makes the link work after a full page refresh.
  useEffect(() => {
    const hash = window.location.hash

    if (!hash.startsWith('#plan-')) {
      return
    }

    const planId = hash.replace('#plan-', '').trim()

    if (!planId || loadingProjects || loadingPlans) {
      return
    }

    const plan = researchPlans.find(
      (item) => item.id === planId,
    )

    if (!plan) {
      return
    }

    const project = projects.find(
      (item) => item.id === plan.project_id,
    )

    if (!project) {
      return
    }

    setFocusedProjectId(project.id)
    setExpandedPlanId(plan.id)
    setShowArchived(false)
  }, [
    loadingProjects,
    loadingPlans,
    projects,
    researchPlans,
  ])

  // Scroll to the exact plan after the focused project and expanded
  // plan have rendered.
  useEffect(() => {
    if (!expandedPlanId) {
      return
    }

    const hash = window.location.hash

    if (!hash.startsWith('#plan-')) {
      return
    }

    const planId = hash.replace('#plan-', '').trim()

    if (planId !== expandedPlanId) {
      return
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document
          .getElementById(`research-plan-${planId}`)
          ?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          })
      })
    })
  }, [expandedPlanId, focusedProjectId])

  async function handleProjectStatusChange(
    projectId: string,
    status: 'active' | 'archived',
  ) {
    const project = projects.find((item) => item.id === projectId)

    if (!project) {
      return
    }

    const action = status === 'archived' ? 'archive' : 'restore'
    const confirmed = window.confirm(
      status === 'archived'
        ? `Archive \"${project.name}\"? Your papers and research plans will stay safe.`
        : `Restore \"${project.name}\" to your active projects?`,
    )

    if (!confirmed) {
      return
    }

    setUpdatingProjectId(projectId)
    setError('')
    setSuccess('')

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        throw new Error(
          `You must be signed in to ${action} projects.`,
        )
      }

      const { data, error: updateError } = await supabase
        .from('research_projects')
        .update({
          status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', projectId)
        .eq('user_id', user.id)
        .select(
          'id, name, description, status, created_at, updated_at',
        )
        .single()

      if (updateError) {
        throw new Error(updateError.message)
      }

      setProjects((current) =>
        current.map((item) =>
          item.id === projectId
            ? (data as ResearchProject)
            : item,
        ),
      )

      if (status === 'archived') {
        setFocusedProjectId(null)
        setSuccess('Research project archived.')
      } else {
        setShowArchived(false)
        setSuccess('Research project restored.')
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Unable to ${action} research project.`,
      )
    } finally {
      setUpdatingProjectId('')
    }
  }

  function focusProject(projectId: string) {
    setFocusedProjectId((current) =>
      current === projectId ? null : projectId,
    )

    requestAnimationFrame(() => {
      document
        .getElementById(`project-${projectId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function showAllProjects() {
    setFocusedProjectId(null)
  }

  async function handleCreateProject() {
    const trimmedName = projectName.trim()
    const trimmedDescription =
      description.trim()

    setError('')
    setSuccess('')

    if (!trimmedName) {
      setError('Please enter a project name.')
      return
    }

    if (!trimmedDescription) {
      setError(
        'Please enter a project description.',
      )
      return
    }

    setCreating(true)

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        throw new Error(
          'You must be signed in to create a project.',
        )
      }

      const { data, error: insertError } =
        await supabase
          .from('research_projects')
          .insert({
            user_id: user.id,
            name: trimmedName,
            description: trimmedDescription,
            status: 'active',
          })
          .select(
            'id, name, description, status, created_at, updated_at',
          )
          .single()

      if (insertError) {
        throw new Error(insertError.message)
      }

      setProjects((current) => [
        data as ResearchProject,
        ...current,
      ])

      setProjectName('')
      setDescription('')
      setSuccess('Research project created.')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create research project.',
      )
    } finally {
      setCreating(false)
    }
  }

  function getProjectPapers(projectId: string) {
    return savedPapers.filter(
      (paper) => paper.project_id === projectId,
    )
  }

  function getProjectPlans(projectId: string) {
    return researchPlans.filter(
      (plan) => plan.project_id === projectId,
    )
  }

  async function handleMovePaper(paperId: string) {
    if (!moveTargetProjectId) {
      setError('Please select a destination project.')
      return
    }

    const paper = savedPapers.find((item) => item.id === paperId)

    if (!paper) {
      return
    }

    if (paper.project_id === moveTargetProjectId) {
      setError('This paper is already in that project.')
      return
    }

    setMovingPaper(true)
    setError('')
    setSuccess('')

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        throw new Error(
          'You must be signed in to move saved papers.',
        )
      }

      const { data, error: updateError } = await supabase
        .from('saved_papers')
        .update({
          project_id: moveTargetProjectId,
        })
        .eq('id', paperId)
        .eq('user_id', user.id)
        .select(
          'id, project_id, title, authors, journal, publication_year, pmid, url',
        )
        .single()

      if (updateError) {
        throw new Error(updateError.message)
      }

      setSavedPapers((current) =>
        current.map((item) =>
          item.id === paperId
            ? (data as SavedPaper)
            : item,
        ),
      )

      setMovingPaperId('')
      setMoveTargetProjectId('')
      setSuccess('Paper moved to the selected project.')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to move paper.',
      )
    } finally {
      setMovingPaper(false)
    }
  }

  async function handleDeletePlan(planId: string) {
    const confirmed = window.confirm(
      'Delete this research plan? This cannot be undone.',
    )

    if (!confirmed) {
      return
    }

    setDeletingPlanId(planId)
    setError('')

    try {
      await deleteResearchPlan(planId)
      setResearchPlans((current) =>
        current.filter((plan) => plan.id !== planId),
      )

      setExpandedPlanId((current) =>
        current === planId ? null : current,
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to delete research plan.',
      )
    } finally {
      setDeletingPlanId('')
    }
  }

  const activeProjects = projects.filter(
    (project) => project.status === 'active',
  )

  const archivedProjects = projects.filter(
    (project) => project.status === 'archived',
  )

  const visibleProjects = focusedProjectId
    ? projects.filter((project) => project.id === focusedProjectId)
    : activeProjects

  return (
    <section
      id="workspace"
      className="border-t border-[#d6e0d1] bg-[#fafbf7] px-5 py-16 md:px-8 md:py-20"
    >
      <div className="mx-auto max-w-[1200px]">

        {/* Header */}
        <div className="mb-10 max-w-[700px]">
          <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#68806e]">
            Research workspace
          </p>

          <h2 className="font-serif text-[36px] leading-[0.95] tracking-[-0.045em] text-[#17301c] sm:text-[44px] md:text-[58px]">
            Your research,
            <br />
            organized.
          </h2>

          <p className="mt-4 max-w-[600px] text-[14px] leading-6 text-[#617066]">
            Create focused research projects and
            keep the literature behind each
            investigation in one place.
          </p>
        </div>

        {/* Create project */}
        <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">

          <div className="rounded-[24px] border border-[#d6e0d1] bg-[#f5f7f0] p-4 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#17301c] text-[#f5f7f0]">
                <FolderPlus size={17} />
              </div>

              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#68806e]">
                  New project
                </p>

                <h3 className="font-serif text-[23px] text-[#17301c]">
                  Start an investigation
                </h3>
              </div>
            </div>

            <div className="mt-6 space-y-4">

              <input
                type="text"
                value={projectName}
                onChange={(event) =>
                  setProjectName(event.target.value)
                }
                placeholder="Project name"
                className="w-full rounded-xl border border-[#cbd8c8] bg-[#fafbf7] px-4 py-3 text-[13px] text-[#17301c] outline-none placeholder:text-[#9aa79d] focus:border-[#6f9276] focus:ring-2 focus:ring-[#dfe9db]"
              />

              <textarea
                value={description}
                onChange={(event) =>
                  setDescription(event.target.value)
                }
                placeholder="What are you investigating?"
                rows={5}
                className="w-full resize-none rounded-xl border border-[#cbd8c8] bg-[#fafbf7] px-4 py-3 text-[13px] leading-5 text-[#17301c] outline-none placeholder:text-[#9aa79d] focus:border-[#6f9276] focus:ring-2 focus:ring-[#dfe9db]"
              />

              <button
                type="button"
                onClick={handleCreateProject}
                disabled={creating}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#17301c] px-6 py-3.5 text-[13px] font-semibold text-[#f5f7f0] transition hover:bg-[#214a29] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating ? (
                  <>
                    <Loader2
                      size={15}
                      className="animate-spin"
                    />
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus size={15} />
                    Create project
                  </>
                )}
              </button>

              {error && (
                <div className="rounded-xl border border-[#e2c9c4] bg-[#fbefed] px-4 py-3 text-[12px] leading-5 text-[#8a5148]">
                  {error}
                </div>
              )}

              {success && (
                <div className="rounded-xl border border-[#cbd8c8] bg-[#eef3e9] px-4 py-3 text-[12px] leading-5 text-[#526358]">
                  {success}
                </div>
              )}
            </div>
          </div>

          {/* Projects */}
          <div>
            <div className="mb-4 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#68806e]">
                  Your projects
                </p>

                <p className="mt-1 text-[12px] text-[#829087]">
                  {focusedProjectId
                    ? 'Focused investigation'
                    : `${activeProjects.length} ${activeProjects.length === 1 ? 'active project' : 'active projects'}`}
                </p>
              </div>

              {focusedProjectId && (
                <button
                  type="button"
                  onClick={showAllProjects}
                  className="border border-[#cbd8c8] bg-[#fafbf7] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#526358] transition hover:bg-[#eef3e9] hover:text-[#17301c]"
                >
                  Show all projects
                </button>
              )}
            </div>

            {loadingProjects ? (
              <div className="flex items-center justify-center rounded-[24px] border border-[#d6e0d1] bg-[#f5f7f0] px-6 py-16">
                <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.15em] text-[#68806e]">
                  <Loader2
                    size={15}
                    className="animate-spin"
                  />
                  Loading projects...
                </div>
              </div>
            ) : visibleProjects.length === 0 ? (
              <div className="rounded-[24px] border border-dashed border-[#cbd8c8] bg-[#f5f7f0] px-6 py-16 text-center">
                <p className="font-serif text-[25px] text-[#17301c]">
                  {focusedProjectId
                    ? 'This project is no longer active.'
                    : 'No active research projects yet.'}
                </p>

                <p className="mt-2 text-[13px] text-[#718076]">
                  {focusedProjectId
                    ? 'Use the archived projects area to restore it.'
                    : 'Create your first investigation using the form beside this panel.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleProjects.map((project) => {
                  const projectPapers =
                    getProjectPapers(project.id)

                  return (
                    <article
                      id={`project-${project.id}`}
                      key={project.id}
                      className={`rounded-[24px] border p-6 transition-all duration-300 ${
                        focusedProjectId === project.id
                          ? 'border-[#8ea88d] bg-[#eef3e9] shadow-[0_12px_30px_rgba(23,48,28,0.07)]'
                          : 'border-[#d6e0d1] bg-[#f5f7f0]'
                      }`}
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <button
                          type="button"
                          onClick={() => focusProject(project.id)}
                          className="min-w-0 flex-1 text-left"
                          aria-label={`Focus ${project.name}`}
                        >
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#68806e]">
                              {focusedProjectId === project.id ? 'Focused project' : 'Active project'}
                            </span>

                            <span className="text-[10px] uppercase tracking-[0.12em] text-[#9aa79d]">
                              {projectPapers.length} {projectPapers.length === 1 ? 'paper' : 'papers'}
                            </span>

                            <span className="text-[10px] uppercase tracking-[0.12em] text-[#9aa79d]">
                              {getProjectPlans(project.id).length} {getProjectPlans(project.id).length === 1 ? 'plan' : 'plans'}
                            </span>
                          </div>

                          <h3 className="mt-2 font-serif text-[27px] leading-tight tracking-[-0.025em] text-[#17301c]">
                            {project.name}
                          </h3>

                          {project.description && (
                            <p className="mt-2 text-[13px] leading-5 text-[#617066]">
                              {project.description}
                            </p>
                          )}

                          <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#68806e]">
                            {focusedProjectId === project.id
                              ? 'Click to show all projects'
                              : 'Click to focus this project'}
                          </p>
                        </button>

                        <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
                          <button
                            type="button"
                            onClick={() => focusProject(project.id)}
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#cbd8c8] bg-[#fafbf7] text-[#829087] transition hover:bg-[#eef3e9] hover:text-[#17301c]"
                            aria-label={`Focus ${project.name}`}
                          >
                            <ArrowUpRight size={17} />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleProjectStatusChange(
                                project.id,
                                'archived',
                              )
                            }
                            disabled={updatingProjectId === project.id}
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#cbd8c8] bg-[#fafbf7] text-[#829087] transition hover:bg-[#eef3e9] hover:text-[#17301c] disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label={`Archive ${project.name}`}
                            title="Archive project"
                          >
                            {updatingProjectId === project.id ? (
                              <Loader2 size={15} className="animate-spin" />
                            ) : (
                              <Archive size={15} />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Papers in project */}
                      {loadingPapers ? (
                        <div className="mt-5 border-t border-[#d6e0d1] pt-5">
                          <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#829087]">
                            <Loader2
                              size={14}
                              className="animate-spin"
                            />
                            Loading papers...
                          </div>
                        </div>
                      ) : projectPapers.length > 0 ? (
                        <div className="mt-5 border-t border-[#d6e0d1] pt-5">
                          <p className="mb-3 text-[10px] font-medium uppercase tracking-[0.18em] text-[#829087]">
                            Saved literature
                          </p>

                          <div className="space-y-2">
                            {projectPapers.map((paper) => (
                              <div
                                key={paper.id}
                                className="rounded-xl border border-[#d6e0d1] bg-[#fafbf7] px-4 py-3"
                              >
                                <div className="flex items-center justify-between gap-4">
                                  <div className="min-w-0">
                                    <p className="truncate text-[13px] font-medium text-[#17301c]">
                                      {paper.title}
                                    </p>

                                    <div className="mt-1 flex flex-wrap gap-2 text-[10px] uppercase tracking-[0.08em] text-[#829087]">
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

                                      {paper.pmid && (
                                        <span>
                                          PMID {paper.pmid}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setMovingPaperId(
                                          (current) =>
                                            current === paper.id
                                              ? ''
                                              : paper.id,
                                        )
                                        setMoveTargetProjectId('')
                                        setError('')
                                      }}
                                      className="flex h-9 items-center gap-1.5 rounded-full border border-[#cbd8c8] px-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#617066] transition hover:bg-[#eef3e9] hover:text-[#17301c]"
                                    >
                                      <ArrowRightLeft size={13} />
                                      Move
                                    </button>

                                    {paper.url && (
                                      <a
                                        href={paper.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#cbd8c8] text-[#617066] transition hover:bg-[#eef3e9] hover:text-[#17301c]"
                                        aria-label={`Open ${paper.title}`}
                                      >
                                        <ExternalLink
                                          size={14}
                                        />
                                      </a>
                                    )}
                                  </div>
                                </div>

                                {movingPaperId === paper.id && (
                                  <div className="mt-3 border-t border-[#d6e0d1] pt-3">
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                      <select
                                        value={moveTargetProjectId}
                                        onChange={(event) =>
                                          setMoveTargetProjectId(
                                            event.target.value,
                                          )
                                        }
                                        className="min-w-0 flex-1 rounded-lg border border-[#cbd8c8] bg-[#f5f7f0] px-3 py-2 text-[11px] text-[#17301c] outline-none focus:border-[#6f9276] focus:ring-2 focus:ring-[#dfe9db]"
                                      >
                                        <option value="">
                                          Select destination project
                                        </option>

                                        {activeProjects
                                          .filter(
                                            (target) =>
                                              target.id !== project.id,
                                          )
                                          .map((target) => (
                                            <option
                                              key={target.id}
                                              value={target.id}
                                            >
                                              {target.name}
                                            </option>
                                          ))}
                                      </select>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleMovePaper(
                                            paper.id,
                                          )
                                        }
                                        disabled={
                                          movingPaper ||
                                          !moveTargetProjectId
                                        }
                                        className="rounded-full bg-[#17301c] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#f5f7f0] transition hover:bg-[#214a29] disabled:cursor-not-allowed disabled:opacity-50"
                                      >
                                        {movingPaper
                                          ? 'Moving...'
                                          : 'Move paper'}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setMovingPaperId('')
                                          setMoveTargetProjectId('')
                                        }}
                                        className="rounded-full border border-[#cbd8c8] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#617066] transition hover:bg-[#eef3e9] hover:text-[#17301c]"
                                      >
                                        Cancel
                                      </button>
                                    </div>

                                    {activeProjects.filter(
                                      (target) =>
                                        target.id !== project.id,
                                    ).length === 0 && (
                                      <p className="mt-2 text-[11px] text-[#829087]">
                                        Create another active project before moving this paper.
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-5 border-t border-[#d6e0d1] pt-5">
                          <p className="text-[12px] text-[#829087]">
                            No papers saved to this
                            project yet.
                          </p>
                        </div>
                      )}

                      {/* Research plans in project */}
                      {(() => {
                        const projectPlans = getProjectPlans(project.id)

                        if (loadingPlans) {
                          return (
                            <div className="mt-5 border-t border-[#d6e0d1] pt-5">
                              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#829087]">
                                <Loader2
                                  size={14}
                                  className="animate-spin"
                                />
                                Loading research plans...
                              </div>
                            </div>
                          )
                        }

                        if (projectPlans.length === 0) {
                          return (
                            <div className="mt-5 border-t border-[#d6e0d1] pt-5">
                              <p className="text-[12px] text-[#829087]">
                                No research plans saved to this project yet.
                              </p>
                            </div>
                          )
                        }

                        return (
                          <div className="mt-5 border-t border-[#d6e0d1] pt-5">
                            <div className="mb-3 flex items-center justify-between gap-4">
                              <div>
                                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#829087]">
                                  Research plans
                                </p>
                                <p className="mt-1 text-[11px] text-[#9aa79d]">
                                  AI-generated directions you chose to keep.
                                </p>
                              </div>
                            </div>

                            <div className="space-y-3">
                              {projectPlans.map((plan) => (
                                <article
                                  id={`research-plan-${plan.id}`}
                                  key={plan.id}
                                  className={`border p-4 transition ${
                                    expandedPlanId === plan.id
                                      ? 'border-[#9eb39b] bg-[#eef3e9]'
                                      : 'border-[#cbd8c8] bg-[#fafbf7]'
                                  }`}
                                >
                                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="min-w-0">
                                      <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#68806e]">
                                        Proposed direction
                                      </p>

                                      <h4 className="mt-1 font-serif text-[20px] leading-tight text-[#17301c]">
                                        {plan.research_direction}
                                      </h4>

                                      <p className="mt-2 text-[12px] font-medium leading-5 text-[#526358]">
                                        {plan.paper_title}
                                      </p>

                                      {plan.research_question && (
                                        <p className="mt-2 line-clamp-3 text-[12px] leading-5 text-[#718076]">
                                          {plan.research_question}
                                        </p>
                                      )}

                                      {expandedPlanId === plan.id && (
                                        <div className="mt-5 space-y-4 border-t border-[#d6e0d1] pt-5">
                                          {[
                                            ['Hypothesis', plan.hypothesis],
                                            ['Objectives', plan.objectives],
                                            ['Data requirements', plan.data_requirements],
                                            ['Methodology', plan.methodology],
                                            ['Bioinformatics approach', plan.bioinformatics_approach],
                                            ['Expected outcomes', plan.expected_outcomes],
                                            ['Limitations', plan.limitations],
                                            ['Next steps', plan.next_steps],
                                          ].map(([label, value]) => {
                                            const items = Array.isArray(value)
                                              ? value
                                              : value
                                                ? [value]
                                                : []
                                            if (items.length === 0) return null
                                            return (
                                              <div key={String(label)}>
                                                <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#68806e]">
                                                  {String(label)}
                                                </p>
                                                <ul className="mt-2 space-y-1.5 text-[12px] leading-5 text-[#617066]">
                                                  {items.map((item, index) => (
                                                    <li key={`${String(label)}-${index}`} className="flex gap-2">
                                                      <span className="text-[#9aa79d]">•</span>
                                                      <span>{String(item)}</span>
                                                    </li>
                                                  ))}
                                                </ul>
                                              </div>
                                            )
                                          })}
                                        </div>
                                      )}

                                      <p className="mt-3 text-[10px] uppercase tracking-[0.1em] text-[#9aa79d]">
                                        Saved{' '}
                                        {new Date(
                                          plan.created_at,
                                        ).toLocaleDateString()}
                                        {plan.pmid
                                          ? ` · PMID ${plan.pmid}`
                                          : ''}
                                      </p>
                                    </div>

                                    <div className="flex shrink-0 flex-col gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedPlanId((current) =>
                                            current === plan.id ? null : plan.id,
                                          )
                                        }
                                        className="border border-[#cbd8c8] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#526358] transition hover:bg-[#eef3e9]"
                                      >
                                        {expandedPlanId === plan.id
                                          ? 'Hide plan'
                                          : 'View full plan'}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDeletePlan(plan.id)
                                        }
                                        disabled={
                                          deletingPlanId === plan.id
                                        }
                                        className="border border-[#dec8c3] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#8a5b53] transition hover:bg-[#fbefed] disabled:cursor-not-allowed disabled:opacity-50"
                                      >
                                        {deletingPlanId === plan.id
                                          ? 'Deleting'
                                          : 'Delete'}
                                      </button>
                                    </div>
                                  </div>
                                </article>
                              ))}
                            </div>
                          </div>
                        )
                      })()}
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {archivedProjects.length > 0 && !focusedProjectId && (
          <div className="mt-8 border-t border-[#d6e0d1] pt-6">
            <button
              type="button"
              onClick={() => setShowArchived((current) => !current)}
              className="flex w-full items-center justify-between border border-[#d6e0d1] bg-[#f5f7f0] px-5 py-4 text-left transition hover:bg-[#eef3e9]"
            >
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#829087]">
                  Archived projects
                </p>
                <p className="mt-1 text-[12px] text-[#9aa79d]">
                  {archivedProjects.length}{' '}
                  {archivedProjects.length === 1 ? 'project' : 'projects'} kept safely out of your active workspace.
                </p>
              </div>

              <ArrowUpRight
                size={15}
                className={`text-[#829087] transition-transform ${showArchived ? 'rotate-90' : ''}`}
              />
            </button>

            {showArchived && (
              <div className="mt-3 space-y-3">
                {archivedProjects.map((project) => (
                  <article
                    key={project.id}
                    className="border border-[#d6e0d1] bg-[#f5f7f0] p-5"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#9aa79d]">
                          Archived project
                        </p>
                        <h3 className="mt-1 font-serif text-[22px] leading-tight text-[#17301c]">
                          {project.name}
                        </h3>
                        {project.description && (
                          <p className="mt-2 text-[12px] leading-5 text-[#718076]">
                            {project.description}
                          </p>
                        )}
                        <p className="mt-2 text-[10px] uppercase tracking-[0.1em] text-[#9aa79d]">
                          {getProjectPapers(project.id).length}{' '}
                          {getProjectPapers(project.id).length === 1 ? 'paper' : 'papers'}{' '}
                          · {getProjectPlans(project.id).length}{' '}
                          {getProjectPlans(project.id).length === 1 ? 'plan' : 'plans'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleProjectStatusChange(
                            project.id,
                            'active',
                          )
                        }
                        disabled={updatingProjectId === project.id}
                        className="flex shrink-0 items-center gap-2 border border-[#cbd8c8] bg-[#fafbf7] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#526358] transition hover:bg-[#eef3e9] hover:text-[#17301c] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {updatingProjectId === project.id ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <RotateCcw size={13} />
                        )}
                        Restore
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-10 border-t border-[#d6e0d1] pt-5 text-[10px] uppercase tracking-[0.18em] text-[#9aa79d]">
          BioQuery / Research Workspace
        </div>
      </div>
    </section>
  )
}

export default ResearchWorkspace