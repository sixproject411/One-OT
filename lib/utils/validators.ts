import { z } from "zod"
import { POSITIONS } from "@/lib/types/user"

// Login schema (less strict)
export const loginSchema = z.object({
  email: z.string().min(1, "Email is required").email("Invalid email address"),
  password: z
    .string()
    .min(1, "Password is required")
    .min(6, "Password must be at least 6 characters"),
  rememberMe: z.boolean().default(true),
})

// Register schema (more strict)
export const registerSchema = z.object({
  // NEW FIELDS (in order)
  fullName: z
    .string()
    .min(1, "Full name is required")
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name is too long")
    .trim(),

  idNumber: z
    .string()
    .min(1, "ID number is required")
    .min(3, "ID number must be at least 3 characters")
    .max(50, "ID number is too long")
    .trim(),

  phoneNumber: z
    .string()
    .min(1, "Phone number is required")
    .min(8, "Phone number must be at least 8 digits")
    .max(15, "Phone number is too long")
    .regex(
      /^[0-9+\-\s()]*$/,
      "Phone number can only contain numbers and +, -, (, ), spaces"
    )
    .trim(),

  position: z.enum(POSITIONS, {
    message: "Please select a valid position",
  }),

  // EXISTING FIELDS
  email: z.string().min(1, "Email is required").email("Invalid email address"),
  password: z
    .string()
    .min(1, "Password is required")
    .min(8, "Password must be at least 8 characters"),
})

// Forgot password schema
export const forgotPasswordSchema = z.object({
  email: z.string().min(1, "Email is required").email("Invalid email address"),
})

// Type inference for forms
export type LoginFormData = z.input<typeof loginSchema>
export type RegisterFormData = z.infer<typeof registerSchema>
export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>
