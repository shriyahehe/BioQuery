import { supabase } from './lib/supabase'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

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