import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl) {
  throw new Error('Missing VITE_SUPABASE_URL in .env.local')
}

if (!supabasePublishableKey) {
  throw new Error('Missing VITE_SUPABASE_PUBLISHABLE_KEY in .env.local')
}

export const supabase = createClient(
  supabaseUrl,
  supabasePublishableKey,
  {
    auth: {
      // Keep the browser session across reloads and restore it automatically.
      persistSession: true,
      // Refresh access tokens while the user remains active.
      autoRefreshToken: true,
      // Process auth redirects such as email confirmation links.
      detectSessionInUrl: true,
    },
  },
)
