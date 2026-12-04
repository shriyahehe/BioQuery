import { supabase } from './lib/supabase'

import { API_URL } from './lib/apiConfig'

export async function authenticatedApiFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const { data: { session }, error } = await supabase.auth.getSession()

  if (error) {
    throw new Error(`Unable to retrieve your sign-in session: ${error.message}`)
  }

  if (!session?.access_token) {
    throw new Error('Please sign in to use BioQuery AI features.')
  }

  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${session.access_token}`)

  return fetch(input, { ...init, headers })
}


export type ApiHealthResponse = {
  status: string
  service: string
}

export type SupabaseHealthRow = {
  id: number
  status: string
  created_at: string
}

export async function checkApiHealth(): Promise<ApiHealthResponse> {
  const response = await fetch(`${API_URL}/api/health`)

  if (!response.ok) {
    throw new Error('BioQuery API is not responding')
  }

  return response.json() as Promise<ApiHealthResponse>
}

export async function checkSupabaseConnection(): Promise<SupabaseHealthRow | null> {
  const { data, error } = await supabase
    .from('health_check')
    .select('id, status, created_at')
    .order('id', { ascending: false })
    .limit(1)

  if (error) {
    throw new Error(`Supabase connection failed: ${error.message}`)
  }

  return data?.[0] ?? null
}