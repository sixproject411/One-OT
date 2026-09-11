"use client"

import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { LoaderCircle } from "lucide-react"

import { AuthFormAlert } from "@/components/auth/auth-form-alert"
import { AUTH_INPUT_ATTRIBUTES } from "@/components/auth/auth-form-contract"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  forgotPasswordSchema,
  type ForgotPasswordFormData,
} from "@/lib/utils/validators"
import { resetPassword } from "@/lib/firebase/auth"

export function ForgotPasswordForm() {
  const [serverError, setServerError] = useState<string | null>(null)
  const [sentEmail, setSentEmail] = useState<string | null>(null)
  const form = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    shouldFocusError: true,
    defaultValues: {
      email: "",
    },
  })

  async function onSubmit(data: ForgotPasswordFormData) {
    setServerError(null)
    const { error } = await resetPassword(data.email)

    if (error) {
      setServerError(error)
      return
    }

    setSentEmail(data.email)
    toast.success("Password reset link sent")
  }

  if (sentEmail) {
    return (
      <div className="space-y-4">
        <AuthFormAlert
          message={`A password reset link was sent to ${sentEmail}. Check your inbox and spam folder.`}
          variant="success"
        />
        <Button className="w-full" type="button" variant="outline" onClick={() => setSentEmail(null)}>
          Send another link
        </Button>
      </div>
    )
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {serverError ? <AuthFormAlert message={serverError} variant="error" /> : null}
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  placeholder="name@example.com"
                  required
                  {...AUTH_INPUT_ATTRIBUTES.forgotPasswordEmail}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button
          type="submit"
          className="w-full"
          disabled={form.formState.isSubmitting}
        >
          {form.formState.isSubmitting ? (
            <>
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              Sending reset email…
            </>
          ) : (
            "Send reset link"
          )}
        </Button>
      </form>
    </Form>
  )
}
