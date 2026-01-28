"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertTriangle } from "lucide-react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { createPosition, updatePosition } from "@/lib/firebase/positions"
import type { PositionOptions } from "@/lib/types/position"

const positionFormSchema = z.object({
  name: z.string().min(2, "Position name must be at least 2 characters").max(100, "Position name is too long"),
  department: z.string().min(1, "Please select a department"),
  level: z.string().min(1, "Please select a level"),
  description: z.string().max(500, "Description is too long").optional().or(z.literal("")),
  order: z.string().min(1, "Order is required"),
  active: z.boolean(),
})

type PositionFormData = z.infer<typeof positionFormSchema>

interface PositionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  position: {
    id: string
    name: string
    department: string
    level: string
    description: string
    order: number
    active: boolean
  } | null
  adminEmail: string
  positionOptions: PositionOptions | null
  onManageOptions?: () => void
}

export function PositionDialog({
  open,
  onOpenChange,
  position,
  adminEmail,
  positionOptions,
  onManageOptions,
}: PositionDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const isEditMode = !!position
  const departmentOptions = useMemo(
    () => positionOptions?.departments ?? [],
    [positionOptions]
  )
  const levelOptions = useMemo(
    () => positionOptions?.levels ?? [],
    [positionOptions]
  )
  const hasOptions = departmentOptions.length > 0 && levelOptions.length > 0
  const defaultDepartment = departmentOptions[0] ?? ""
  const defaultLevel = levelOptions[0] ?? ""

  const form = useForm<PositionFormData>({
    resolver: zodResolver(positionFormSchema),
    defaultValues: {
      name: "",
      department: defaultDepartment,
      level: defaultLevel,
      description: "",
      order: "10",
      active: true,
    },
  })

  useEffect(() => {
    if (position && open) {
      form.reset({
        name: position.name,
        department: position.department,
        level: position.level,
        description: position.description || "",
        order: String(position.order),
        active: position.active,
      })
    } else if (!open) {
      form.reset({
        name: "",
        department: defaultDepartment,
        level: defaultLevel,
        description: "",
        order: "10",
        active: true,
      })
    }
  }, [position, open, form, defaultDepartment, defaultLevel])

  async function onSubmit(data: PositionFormData) {
    setIsSubmitting(true)

    try {
      if (!hasOptions) {
        toast.error("Please configure department and level options first")
        setIsSubmitting(false)
        return
      }

      const orderNum = parseInt(data.order, 10)
      if (isNaN(orderNum) || orderNum < 1 || orderNum > 99) {
        toast.error("Order must be a number between 1 and 99")
        setIsSubmitting(false)
        return
      }

      const formData = {
        name: data.name.trim(),
        department: data.department,
        level: data.level,
        description: data.description || "",
        order: orderNum,
        active: data.active,
      }

      if (isEditMode) {
        const { error } = await updatePosition(position.id, formData, adminEmail)
        if (error) {
          toast.error(error)
          setIsSubmitting(false)
          return
        }
        toast.success(`Position "${data.name}" updated`)
      } else {
        const { error } = await createPosition(formData, adminEmail)
        if (error) {
          toast.error(error)
          setIsSubmitting(false)
          return
        }
        toast.success(`Position "${data.name}" created`)
      }

      onOpenChange(false)
      form.reset({
        name: "",
        department: defaultDepartment,
        level: defaultLevel,
        description: "",
        order: "10",
        active: true,
      })
    } catch (error) {
      console.error("Position form error:", error)
      toast.error("An unexpected error occurred")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>
            {isEditMode ? "Edit Position" : "Add New Position"}
          </DialogTitle>
          <DialogDescription>
            {isEditMode
              ? "Update position details below"
              : "Create a new organizational position"}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {!hasOptions && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Department and level options are not configured yet. Add them
                    before creating or editing positions.
                  </span>
                  {onManageOptions && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onManageOptions}
                    >
                      Configure Options
                    </Button>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Position Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., SM TEKNIK" {...field} />
                  </FormControl>
                  <FormDescription>
                    This will be displayed in dropdown menus
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="department"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Department</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={!hasOptions}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select department" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {departmentOptions.map((dept) => (
                          <SelectItem key={dept} value={dept}>
                            {dept}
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
                name="level"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Level</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={!hasOptions}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select level" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {levelOptions.map((level) => (
                          <SelectItem key={level} value={level}>
                            {level}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description (Optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Brief description of the position..."
                      className="resize-none"
                      rows={3}
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="order"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Display Order</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        max={99}
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>Sort order in dropdowns</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="active"
                render={({ field }) => (
                  <FormItem className="flex flex-col justify-end">
                    <div className="flex items-center space-x-2">
                      <FormControl>
                        <Checkbox
                          checked={field.value ?? false}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="!mt-0 cursor-pointer">
                        Active
                      </FormLabel>
                    </div>
                    <FormDescription>
                      Only active positions appear in dropdowns
                    </FormDescription>
                  </FormItem>
                )}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting || !hasOptions}>
                {isSubmitting
                  ? "Saving..."
                  : isEditMode
                    ? "Update Position"
                    : "Create Position"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
