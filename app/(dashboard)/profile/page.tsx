import { AISettings } from "@/components/profile/ai-settings"
import { ChangePasswordForm } from "@/components/profile/change-password-form"
import { ProfileEditForm } from "@/components/profile/profile-edit-form"
import { ProfileView } from "@/components/profile/profile-view"

export default function ProfilePage() {
  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="mb-6 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
          Account
        </p>
        <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
          Profile Settings
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Review your account information, update contact details, and manage your
          password.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <ProfileView />
        </div>
        <div className="space-y-6">
          <ProfileEditForm />
          <AISettings />
          <ChangePasswordForm />
        </div>
      </div>
    </div>
  )
}
