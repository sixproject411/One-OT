import { AISettings } from "@/components/settings/ai-settings"
import { FontSizeSettings } from "@/components/settings/font-size-settings"

export default function SettingsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="mb-6 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
          Preferences
        </p>
        <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">Settings</h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Adjust your reading preferences and AI assistant selection.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FontSizeSettings />
        <AISettings />
      </div>
    </div>
  )
}
