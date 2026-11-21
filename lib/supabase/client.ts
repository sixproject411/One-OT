import { createClient } from "@supabase/supabase-js"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

function projectRefFromAnonKey(key: string): string | null {
  try {
    const segment = key.split(".")[1]
    if (!segment) return null
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/")
    if (typeof atob !== "function") return null
    const payload = JSON.parse(atob(normalized))
    return typeof payload.ref === "string" ? payload.ref : null
  } catch {
    return null
  }
}

function projectRefFromUrl(url: string): string | null {
  try {
    return new URL(url).hostname.split(".")[0] || null
  } catch {
    return null
  }
}

const urlRef = supabaseUrl ? projectRefFromUrl(supabaseUrl) : null
const keyRef = supabaseAnonKey ? projectRefFromAnonKey(supabaseAnonKey) : null
const isProjectMismatch = Boolean(urlRef && keyRef && urlRef !== keyRef)

if (isProjectMismatch) {
  console.error("Supabase URL dan ANON_KEY berasal dari project berbeda", { urlRef, keyRef })
}

export const supabase =
  supabaseUrl && supabaseAnonKey && !isProjectMismatch
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null

export function requireSupabase() {
  if (isProjectMismatch) {
    throw new Error(
      "Konfigurasi Supabase tidak cocok: NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY berasal dari project yang berbeda. Hubungi admin."
    )
  }
  if (!supabase) {
    throw new Error(
      "Supabase belum dikonfigurasi. Set NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local."
    )
  }
  return supabase
}
