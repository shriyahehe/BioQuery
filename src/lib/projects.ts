import { supabase } from './supabase'

export type ResearchProject = {
  id: string
  user_id: string
  name: string
  description: string | null
  status: string
  created_at: string
  updated_at: string
}

export type CreateProjectData = {
  name: string
  description?: string
  status?: string
}

export async function getProjects(): Promise<ResearchProject[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('You must be signed in to view projects.')
  }

  const { data, error } = await supabase
    .from('research_projects')
    .select(
      'id, user_id, name, description, status, created_at, updated_at'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Failed to load projects: ${error.message}`)
  }

  return data ?? []
}

export async function createProject({
  name,
  description,
  status = 'active',
}: CreateProjectData): Promise<ResearchProject> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('You must be signed in to create a project.')
  }

  const { data, error } = await supabase
    .from('research_projects')
    .insert({
      user_id: user.id,
      name,
      description: description || null,
      status,
    })
    .select(
      'id, user_id, name, description, status, created_at, updated_at'
    )
    .single()

  if (error) {
    throw new Error(`Failed to create project: ${error.message}`)
  }

  return data
}

export async function updateProject(
  projectId: string,
  updates: Partial<CreateProjectData>,
): Promise<ResearchProject> {
  const { data, error } = await supabase
    .from('research_projects')
    .update(updates)
    .eq('id', projectId)
    .select(
      'id, user_id, name, description, status, created_at, updated_at'
    )
    .single()

  if (error) {
    throw new Error(`Failed to update project: ${error.message}`)
  }

  return data
}

export async function deleteProject(
  projectId: string,
): Promise<void> {
  const { error } = await supabase
    .from('research_projects')
    .delete()
    .eq('id', projectId)

  if (error) {
    throw new Error(`Failed to delete project: ${error.message}`)
  }
}