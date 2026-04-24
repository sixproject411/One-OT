import { AISettings } from "@/components/profile/ai-settings"
import { ChangePasswordForm } from "@/components/profile/change-password-form"
import { FontSizeSettings } from "@/components/profile/font-size-settings"
import { ProfileEditForm } from "@/components/profile/profile-edit-form"
import { ProfileView } from "@/components/profile/profile-view"

export default function ProfilePage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-6 sm:px-6 lg:px-10">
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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="w-full space-y-6">
          <ProfileView />
        </div>
        <div className="w-full space-y-6">
          <ProfileEditForm />
          <FontSizeSettings />
          <AISettings />
          <ChangePasswordForm />
        </div>
      </div>
    </div>
  )
}
