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

export async function checkApiHealth(): Promise<ApiHealthResponse> {
  const response = await fetch(`${API_URL}/api/health`)

  if (!response.ok) {
    throw new Error('BioQuery API is not responding')
  }

  return response.json() as Promise<ApiHealthResponse>
}