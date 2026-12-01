import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

let configurationError = ''
if (!supabaseUrl || !supabasePublishableKey) {
  configurationError =
    'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local to connect this app.'
} else {
  try {
    const parsedUrl = new URL(supabaseUrl)
    if (parsedUrl.protocol !== 'https:' && parsedUrl.hostname !== 'localhost' && parsedUrl.hostname !== '127.0.0.1') {
      configurationError = 'The Supabase URL must use HTTPS outside local development.'
    }
  } catch {
    configurationError = 'VITE_SUPABASE_URL must be a valid URL.'
  }
}

export const supabaseConfigError = configurationError
export const supabaseClient = configurationError
  ? null
  : createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
      },
    })
