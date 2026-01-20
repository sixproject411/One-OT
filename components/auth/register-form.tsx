"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { Sparkles } from "lucide-react"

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
import { POSITIONS } from "@/lib/types/user"
import { generateRandomAccountData } from "@/lib/utils/random-account"

export function RegisterForm() {
  const router = useRouter()
  const isDevelopment = process.env.NODE_ENV === "development"

  const form = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      idNumber: "",
      phoneNumber: "",
      position: undefined,
      email: "",
      password: "",
    },
  })

  async function onSubmit(data: RegisterFormData) {
    const { error } = await registerWithEmail(data.email, data.password, {
      email: data.email,
      fullName: data.fullName,
      idNumber: data.idNumber,
      phoneNumber: data.phoneNumber,
      position: data.position,
    })

    if (error) {
      toast.error(error)
      return
    }

    toast.success("Registration successful!")
    router.push("/")
  }

  function handleRandomFill() {
    const randomData = generateRandomAccountData()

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
        <FormField
          control={form.control}
          name="fullName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Full Name</FormLabel>
              <FormControl>
                <Input placeholder="John Doe" {...field} />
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
                <Input placeholder="EMP12345" {...field} />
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
                key={field.value}
                onValueChange={field.onChange}
                value={field.value}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select your position" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {POSITIONS.map((position) => (
                    <SelectItem key={position} value={position}>
                      {position}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                <PasswordInput placeholder="••••••••" {...field} />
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
          {form.formState.isSubmitting ? "Creating account..." : "Create account"}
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
