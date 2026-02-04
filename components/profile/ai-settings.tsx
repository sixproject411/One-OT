"use client"

import { useState } from "react"
import { Bot, Check, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAuth } from "@/lib/firebase/auth-context"
import { updateUserAIProvider } from "@/lib/firebase/users"
import { AI_PROVIDER_CONFIGS, DEFAULT_AI_PROVIDER } from "@/lib/ai/providers"
import type { AIProvider } from "@/lib/ai/types"

const providerIcons: Record<AIProvider, string> = {
  openai: "O",
  gemini: "G",
  claude: "C",
}

export function AISettings() {
  const { user, userProfile, refreshProfile } = useAuth()
  const [selectedProvider, setSelectedProvider] = useState<AIProvider>(
    (userProfile?.aiProvider as AIProvider) || DEFAULT_AI_PROVIDER
  )
  const [isSaving, setIsSaving] = useState(false)

  const hasChanges = selectedProvider !== (userProfile?.aiProvider || DEFAULT_AI_PROVIDER)

  async function handleSave() {
    if (!user) return

    setIsSaving(true)
    try {
      const { error } = await updateUserAIProvider(user.uid, selectedProvider)

      if (error) {
        toast.error(error)
        return
      }

      toast.success("AI provider updated successfully")
      refreshProfile?.()
    } catch {
      toast.error("Failed to update AI provider")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Bot className="h-4 w-4 text-primary" />
          </div>
          <div>
            <CardTitle className="text-base">AI Assistant</CardTitle>
            <CardDescription className="text-xs">
              Choose your preferred AI provider
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <label className="text-sm font-medium">Default Provider</label>
          <Select
            value={selectedProvider}
            onValueChange={(value) => setSelectedProvider(value as AIProvider)}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select provider" />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[]).map(
                (provider) => {
                  const config = AI_PROVIDER_CONFIGS[provider]
                  return (
                    <SelectItem key={provider} value={provider}>
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-xs font-semibold text-primary">
                          {providerIcons[provider]}
                        </span>
                        <span>{config.name}</span>
                      </div>
                    </SelectItem>
                  )
                }
              )}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {AI_PROVIDER_CONFIGS[selectedProvider].description}
          </p>
        </div>

        <Button
          onClick={handleSave}
          disabled={!hasChanges || isSaving}
          className="w-full sm:w-auto"
        >
          {isSaving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Check className="mr-2 h-4 w-4" />
              Save Changes
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  )
}
