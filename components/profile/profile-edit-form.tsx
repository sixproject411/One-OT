"use client"

import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { doc, serverTimestamp, updateDoc } from "firebase/firestore"
import { toast } from "sonner"

import { db } from "@/lib/firebase/config"
import { useAuth } from "@/lib/firebase/auth-context"
import { POSITIONS } from "@/lib/types/user"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const profileEditSchema = z.object({
  fullName: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name is too long"),
  phoneNumber: z
    .string()
    .min(8, "Phone number must be valid")
    .max(15, "Phone number is too long"),
  position: z.enum(POSITIONS),
})

type ProfileEditFormValues = z.infer<typeof profileEditSchema>

export function ProfileEditForm() {
  const { user, userProfile, refreshProfile } = useAuth()
  const [isSubmitting, setIsSubmitting] = useState(false)

  const form = useForm<ProfileEditFormValues>({
    resolver: zodResolver(profileEditSchema),
    defaultValues: {
      fullName: "",
      phoneNumber: "",
      position: POSITIONS[0],
    },
  })

  useEffect(() => {
    if (!userProfile) {
      return
    }

    form.reset({
      fullName: userProfile.fullName,
      phoneNumber: userProfile.phoneNumber,
      position: userProfile.position,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile?.uid])

  async function onSubmit(values: ProfileEditFormValues) {
    if (!user) {
      toast.error("Unable to update profile. Please login again.")
      return
    }

    setIsSubmitting(true)
    try {
      await updateDoc(doc(db, "users", user.uid), {
        ...values,
        updatedAt: serverTimestamp(),
      })

      await refreshProfile()

      toast.success("Profile updated successfully")
    } catch (error) {
      console.error("Profile update error:", error)
      toast.error("Failed to update profile")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Edit Profile</CardTitle>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="fullName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Your full name" />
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
                    <Input {...field} placeholder="+62 812 3456 7890" />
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
                        <SelectValue placeholder="Select position" />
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
          </CardContent>
          <CardFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Changes"}
            </Button>
          </CardFooter>
        </form>
      </Form>
    </Card>
  )
}
