"use client"

import { useEffect, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { LoaderCircle, Sparkles } from "lucide-react"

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
import { PasswordInput } from "@/components/ui/password-input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { registerSchema, type RegisterFormData } from "@/lib/utils/validators"
import { registerWithEmail } from "@/lib/firebase/auth"
import { getActivePositions } from "@/lib/firebase/positions"
import type { PositionFirestore } from "@/lib/types/position"
import { generateRandomAccountData } from "@/lib/utils/random-account"

export function RegisterForm() {
  const router = useRouter()
  const isDevelopment = process.env.NODE_ENV === "development"
  const [positions, setPositions] = useState<PositionFirestore[]>([])
  const [loadingPositions, setLoadingPositions] = useState(true)
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    shouldFocusError: true,
    defaultValues: {
      fullName: "",
      idNumber: "",
      phoneNumber: "",
      position: "",
      email: "",
      password: "",
    },
  })

  useEffect(() => {
    async function fetchPositions() {
      try {
        const data = await getActivePositions()
        setPositions(data)
      } finally {
        setLoadingPositions(false)
      }
    }
    fetchPositions()
  }, [])

  async function onSubmit(data: RegisterFormData) {
    setServerError(null)
    const { error } = await registerWithEmail(data.email, data.password, {
      email: data.email,
      fullName: data.fullName,
      idNumber: data.idNumber,
      phoneNumber: data.phoneNumber,
      position: data.position,
    })

    if (error) {
      setServerError(error)
      return
    }

    toast.success("Registration successful!")
    router.push("/")
  }

  async function handleRandomFill() {
    const randomData = await generateRandomAccountData()

    form.setValue("fullName", randomData.fullName)
    form.setValue("idNumber", randomData.idNumber)
    form.setValue("phoneNumber", randomData.phoneNumber)
    form.setValue("position", randomData.position)
    form.setValue("email", randomData.email)
    form.setValue("password", randomData.password)

    toast.success(
      `Random account generated!\nEmail: ${randomData.email}\nPassword: admin123`
    )
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {serverError ? <AuthFormAlert message={serverError} variant="error" /> : null}
        <FormField
          control={form.control}
          name="fullName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Full Name</FormLabel>
              <FormControl>
                <Input placeholder="John Doe" required {...AUTH_INPUT_ATTRIBUTES.registerFullName} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="idNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>ID Number</FormLabel>
              <FormControl>
                <Input placeholder="EMP12345" required {...AUTH_INPUT_ATTRIBUTES.registerIdNumber} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="phoneNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Phone Number</FormLabel>
              <FormControl>
                <Input
                  type="tel"
                  placeholder="+62 812 3456 7890"
                  required
                  {...AUTH_INPUT_ATTRIBUTES.registerPhone}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="position"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Position</FormLabel>
              <Select
                onValueChange={field.onChange}
                value={field.value}
                name={AUTH_INPUT_ATTRIBUTES.registerPosition.name}
                disabled={loadingPositions || positions.length === 0}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        loadingPositions
                          ? "Loading positions..."
                          : positions.length === 0
                            ? "No positions available"
                          : "Select your position"
                      }
                    />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {positions.map((position) => (
                    <SelectItem key={position.id} value={position.name}>
                      <div className="flex flex-col">
                        <span className="font-medium">{position.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {position.department} • {position.level}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!loadingPositions && positions.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No positions available. Please contact admin.
                </p>
              )}
              <FormMessage />
            </FormItem>
          )}
        />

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
                  {...AUTH_INPUT_ATTRIBUTES.registerEmail}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Password</FormLabel>
              <FormControl>
                <PasswordInput required {...AUTH_INPUT_ATTRIBUTES.registerPassword} {...field} />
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
              Creating account…
            </>
          ) : (
            "Create account"
          )}
        </Button>

        {isDevelopment && (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleRandomFill}
            disabled={form.formState.isSubmitting}
          >
            <Sparkles className="mr-2 h-4 w-4" />
            Generate Random Account
          </Button>
        )}
      </form>
    </Form>
  )
}
