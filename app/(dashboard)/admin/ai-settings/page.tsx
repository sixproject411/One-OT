import { AIProviderSettings } from "@/components/admin/ai-provider-settings"

export default function AISettingsPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight">AI Settings</h2>
        <p className="text-sm text-muted-foreground">
          Manage global access to AI providers and models
        </p>
      </div>

      <AIProviderSettings />
    </div>
  )
}
