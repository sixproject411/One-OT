interface TokenProvider {
  getIdToken: () => Promise<string>
}

const AUTO_SYNC_URL = "/api/laporan-teknik/sync?auto=1"

async function postSync(user: TokenProvider, url: string) {
  const token = await user.getIdToken()
  return fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    // Biarkan request tetap terkirim walau halaman langsung berpindah setelah simpan.
    keepalive: true,
  })
}

/**
 * Memicu sinkronisasi Sheet di latar belakang setelah laporan disimpan, supaya
 * baris baru langsung masuk ke Sheet tanpa menekan tombol Sync.
 *
 * Fungsi ini sengaja tidak melempar error: kegagalan sync tidak boleh membuat
 * proses simpan laporan terlihat gagal. Sinkronisasi berikutnya (submit lain,
 * tombol Sync, atau cron harian) akan mengambil alih laporan yang tertinggal.
 */
export async function requestSheetSync(user: TokenProvider | null | undefined): Promise<void> {
  if (!user) return
  try {
    let response = await postSync(user, AUTO_SYNC_URL)
    if (response.status === 409) {
      // Sync lain sedang berjalan; beri jeda lalu coba sekali lagi.
      await new Promise((resolve) => setTimeout(resolve, 8000))
      response = await postSync(user, AUTO_SYNC_URL)
    }
    if (!response.ok) {
      console.warn("Sinkronisasi Sheet otomatis gagal:", response.status)
    }
  } catch (error) {
    console.warn("Sinkronisasi Sheet otomatis gagal:", error)
  }
}
