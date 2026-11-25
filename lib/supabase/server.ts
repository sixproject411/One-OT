import { createClient, type SupabaseClient } from "@supabase/supabase-js"

let cached: SupabaseClient | null = null

/**
 * Klien Supabase khusus server untuk penghapusan file saat retensi.
 * SERVICE_ROLE_KEY sengaja tidak memakai prefix NEXT_PUBLIC_ dan tidak pernah
 * dikirim ke browser.
 */
export function requireSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi. Retensi foto tidak dapat menghapus file dari Supabase."
    )
  }
  if (!cached) {
    cached = createClient(url, serviceRoleKey, { auth: { persistSession: false } })
  }
  return cached
}
