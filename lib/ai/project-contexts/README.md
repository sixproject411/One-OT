# Project Contexts

Folder ini berisi dokumen konteks per proyek untuk UPA-Bot.
Konten di sini akan diinjeksi ke system prompt agar AI bisa memilih konteks
yang relevan secara mandiri.

## Aturan Penulisan
- Bahasa Indonesia saja.
- Gunakan kalimat ringkas, faktual, dan mudah dipahami.
- Hindari data sensitif atau rahasia.
- Isi semua placeholder dalam tanda [ ... ].
- Perbarui bagian "Terakhir diperbarui" saat mengubah konten.

## Daftar Lima File
- README.md (aturan dan daftar konteks)
- cooler-monitor.md (projectId: cooler-monitor)
- energy-monitoring.md (projectId: energy-monitoring)
- tray-watcher.md (projectId: tray-watcher)
- mixer-automation.md (projectId: mixer-automation)

## Referensi UI
Path UI feature berada di `features/<feature>/ui/`:

- `features/cooler-monitor/ui/dashboard.tsx`
- `features/energy-monitoring/ui/dashboard.tsx`
- `features/tray-watcher/ui/dashboard.tsx`
- `features/mixer-automation/ui/dashboard.tsx`

Referensi firmware memakai path `firmware/` relatif terhadap root repository.
