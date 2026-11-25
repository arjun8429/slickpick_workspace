import { createClient } from '@supabase/supabase-js'

type ProfileRow = {
  id: string
  full_name: string
  role: string
  is_active: boolean
}

type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
  }
}

function readProjectUrl(value?: string) {
  if (!value?.trim()) return null
  try {
    const url = new URL(value.trim())
    return ['http:', 'https:'].includes(url.protocol) ? url : null
  } catch {
    return null
  }
}

const projectUrl = readProjectUrl(import.meta.env.VITE_SUPABASE_URL)
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
export const supabase =
  anonKey && projectUrl
    ? createClient<Database>(projectUrl.href, anonKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null

export type AppSupabaseClient = NonNullable<typeof supabase>
