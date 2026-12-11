import type { User } from "firebase/auth"

export type DkmSyncClientResult = {
  ok: boolean
  syncedCount?: number
  failedCount?: number
  skipped?: boolean
  error?: string
}

export async function requestDkmSync(
  user: User | null | undefined,
  options?: { auto?: boolean }
): Promise<DkmSyncClientResult> {
  if (!user) return { ok: false, error: "Sesi login diperlukan." }
  try {
    const token = await user.getIdToken()
    const url = options?.auto
      ? "/api/daftar-kerusakan-mesin/sync?auto=1"
      : "/api/daftar-kerusakan-mesin/sync"
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    })
    const body = (await res.json().catch(() => ({}))) as {
      syncedCount?: number
      failedCount?: number
      skipped?: boolean
      error?: string
    }
    if (!res.ok) {
      return { ok: false, error: body.error || `Gagal sinkron (${res.status})` }
    }
    return {
      ok: true,
      syncedCount: body.syncedCount ?? 0,
      failedCount: body.failedCount ?? 0,
      skipped: body.skipped ?? false,
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal menghubungi server sinkronisasi.",
    }
  }
}
