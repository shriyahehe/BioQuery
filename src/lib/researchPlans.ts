import { supabase } from './supabase'

export type ResearchPlanRecord = {
  id: string
  user_id: string
  project_id: string
  paper_id: string | null
  pmid: string | null
  paper_title: string
  research_direction: string
  research_question: string
  hypothesis: string | null
  objectives: string[]
  data_requirements: string[]
  methodology: string[]
  bioinformatics_approach: string[]
  expected_outcomes: string[]
  limitations: string[]
  next_steps: string[]
  created_at: string
}

type ResearchPlanInsert = Omit<
  ResearchPlanRecord,
  'id' | 'created_at'
>

export async function getResearchPlansForProject(
  projectId: string,
): Promise<ResearchPlanRecord[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('You must be signed in to view research plans.')
  }

  const { data, error } = await supabase
    .from('research_plans')
    .select(
      `
        id,
        user_id,
        project_id,
        paper_id,
        pmid,
        paper_title,
        research_direction,
        research_question,
        hypothesis,
        objectives,
        data_requirements,
        methodology,
        bioinformatics_approach,
        expected_outcomes,
        limitations,
        next_steps,
        created_at
      `,
    )
    .eq('user_id', user.id)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(error.message)
  }

  return (data ?? []) as ResearchPlanRecord[]
}

export async function getAllResearchPlans(): Promise<
  ResearchPlanRecord[]
> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('You must be signed in to view research plans.')
  }

  const { data, error } = await supabase
    .from('research_plans')
    .select(
      `
        id,
        user_id,
        project_id,
        paper_id,
        pmid,
        paper_title,
        research_direction,
        research_question,
        hypothesis,
        objectives,
        data_requirements,
        methodology,
        bioinformatics_approach,
        expected_outcomes,
        limitations,
        next_steps,
        created_at
      `,
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(error.message)
  }

  return (data ?? []) as ResearchPlanRecord[]
}

export async function saveResearchPlan(
  plan: ResearchPlanInsert,
): Promise<ResearchPlanRecord> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('You must be signed in to save a research plan.')
  }

  const { data, error } = await supabase
    .from('research_plans')
    .insert({
      ...plan,
      user_id: user.id,
    })
    .select(
      `
        id,
        user_id,
        project_id,
        paper_id,
        pmid,
        paper_title,
        research_direction,
        research_question,
        hypothesis,
        objectives,
        data_requirements,
        methodology,
        bioinformatics_approach,
        expected_outcomes,
        limitations,
        next_steps,
        created_at
      `,
    )
    .single()

  if (error) {
    throw new Error(error.message)
  }

  return data as ResearchPlanRecord
}

export async function deleteResearchPlan(
  planId: string,
): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('You must be signed in to delete a research plan.')
  }

  const { error } = await supabase
    .from('research_plans')
    .delete()
    .eq('id', planId)
    .eq('user_id', user.id)

  if (error) {
    throw new Error(error.message)
  }
}
