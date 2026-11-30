import { createClient, type SupabaseClient } from "@supabase/supabase-js"

export type SupabaseServerKeyMode = "service_role" | "anon"

let cached: { cacheKey: string; client: SupabaseClient } | null = null

export function getSupabaseServerKeyMode(): SupabaseServerKeyMode | null {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return "service_role"
  if (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) return "anon"
  return null
}

/**
 * Klien Supabase khusus server untuk penghapusan file saat retensi.
 * Memprioritaskan `SUPABASE_SERVICE_ROLE_KEY` (tidak pernah memakai prefix
 * `NEXT_PUBLIC_`), dan fallback ke `NEXT_PUBLIC_SUPABASE_ANON_KEY` bila
 * service role belum dikonfigurasi (bucket `daily-reports` mengizinkan delete).
 */
export function requireSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()

  if (!url || !key) {
    throw new Error(
      "Konfigurasi Supabase server belum lengkap (butuh NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY atau NEXT_PUBLIC_SUPABASE_ANON_KEY)."
    )
  }

  const cacheKey = `${url}::${key}`
  if (!cached || cached.cacheKey !== cacheKey) {
    cached = {
      cacheKey,
      client: createClient(url, key, { auth: { persistSession: false } }),
    }
  }
  return cached.client
}
