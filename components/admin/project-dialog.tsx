"use client"

import { useEffect, useState } from "react"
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
import { IconPicker } from "@/components/admin/icon-picker"
import { AccentColorPicker } from "@/components/admin/accent-color-picker"
import { createProject, updateProject, getNextProjectOrder } from "@/lib/firebase/projects"
import { PROJECT_STATUSES } from "@/lib/types/project"
import { PROJECT_CATEGORIES } from "@/lib/constants/project-config"
import { isValidIconName } from "@/lib/utils/icon-mapper"
import { cn } from "@/lib/utils"
import type { ProjectCategory, AccentColor, ProjectStatus } from "@/lib/types/project"

const projectFormSchema = z.object({
  id: z
    .string()
    .min(3, "Project ID must be at least 3 characters")
    .max(64, "Project ID is too long")
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and dashes only"),
  name: z
    .string()
    .min(3, "Project name must be at least 3 characters")
    .max(100, "Project name is too long")
    .refine((val) => !/[<>]/.test(val), "No HTML tags allowed"),
  description: z
    .string()
    .min(10, "Description must be at least 10 characters")
    .max(500, "Description is too long"),
  iconName: z
    .string()
    .min(1, "Please select an icon")
    .refine(isValidIconName, "Invalid icon selected"),
  category: z.string().min(1, "Please select a category"),
  accentColor: z.string().min(1, "Please select an accent color"),
  status: z.enum(PROJECT_STATUSES),
  statusReason: z
    .string()
    .max(500, "Status reason is too long")
    .optional()
    .or(z.literal("")),
  order: z.string().min(1, "Order is required"),
})

type ProjectFormData = z.infer<typeof projectFormSchema>

interface ProjectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: {
    id: string
    name: string
    description: string
    iconName: string
    category: string
    accentColor: string
    status: string
    statusReason: string
    order: number
  } | null
  adminEmail: string
  onSuccess?: () => void
}

export function ProjectDialog({
  open,
  onOpenChange,
  project,
  adminEmail,
  onSuccess,
}: ProjectDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [defaultOrder, setDefaultOrder] = useState(10)
  const isEditMode = !!project

  const form = useForm<ProjectFormData>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: {
      id: "",
      name: "",
      description: "",
      iconName: "Gauge",
      category: "monitoring",
      accentColor: "sky",
      status: "active",
      statusReason: "",
      order: "10",
    },
  })

  useEffect(() => {
    if (open && !isEditMode) {
      getNextProjectOrder().then((nextOrder) => {
        setDefaultOrder(nextOrder)
        form.setValue("order", String(nextOrder))
      })
    }
  }, [open, isEditMode, form])

  useEffect(() => {
    if (project && open) {
      form.reset({
        id: project.id,
        name: project.name,
        description: project.description,
        iconName: project.iconName,
        category: project.category,
        accentColor: project.accentColor,
        status: project.status as ProjectStatus,
        statusReason: project.statusReason || "",
        order: String(project.order),
      })
    } else if (!open) {
      form.reset({
        id: "",
        name: "",
        description: "",
        iconName: "Gauge",
        category: "monitoring",
        accentColor: "sky",
        status: "active",
        statusReason: "",
        order: String(defaultOrder),
      })
    }
  }, [project, open, form, defaultOrder])

  async function onSubmit(data: ProjectFormData) {
    setIsSubmitting(true)

    try {
      const orderNum = parseInt(data.order, 10)
      if (isNaN(orderNum) || orderNum < 1 || orderNum > 999) {
        toast.error("Order must be a number between 1 and 999")
        setIsSubmitting(false)
        return
      }

      const projectId = isEditMode ? project.id : data.id.trim()

      const formData = {
        id: projectId,
        name: data.name.trim(),
        description: data.description.trim(),
        iconName: data.iconName,
        category: data.category as ProjectCategory,
        accentColor: data.accentColor as AccentColor,
        status: data.status as ProjectStatus,
        statusReason: data.statusReason || "",
        order: orderNum,
      }

      if (isEditMode) {
        const { error } = await updateProject(project.id, formData, adminEmail)
        if (error) {
          toast.error(error)
          setIsSubmitting(false)
          return
        }
        toast.success(`Project "${data.name}" updated`)
      } else {
        const { error } = await createProject(formData, adminEmail)
        if (error) {
          toast.error(error)
          setIsSubmitting(false)
          return
        }
        toast.success(`Project "${data.name}" created`)
      }

      onOpenChange(false)
      onSuccess?.()
      form.reset()
    } catch (error) {
      console.error("Project form error:", error)
      toast.error("An unexpected error occurred")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[650px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditMode ? "Edit Project" : "Create New Project"}
          </DialogTitle>
          <DialogDescription>
            {isEditMode
              ? "Update project details below"
              : "Add a new project to the system"}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Project ID</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g., tray-watcher"
                        {...field}
                        onChange={(event) => {
                          const value = event.target.value
                            .toLowerCase()
                            .replace(/\s+/g, "-")
                          field.onChange(value)
                        }}
                        readOnly={isEditMode}
                        aria-readonly={isEditMode}
                        className={cn(
                          isEditMode && "bg-muted/40 text-muted-foreground"
                        )}
                      />
                    </FormControl>
                    <FormDescription>
                      {isEditMode
                        ? "Project ID is locked after creation"
                        : "Used in URLs. Lowercase, numbers, and dashes only."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Project Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., UPA Energy Monitoring" {...field} />
                    </FormControl>
                    <FormDescription>
                      Displayed in project list and dashboard
                    </FormDescription>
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
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Brief description of the project..."
                      className="resize-none"
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="iconName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Icon</FormLabel>
                  <FormControl>
                    <IconPicker
                      value={field.value}
                      onChange={field.onChange}
                      disabled={isSubmitting}
                    />
                  </FormControl>
                  <FormDescription>
                    Choose an icon that represents this project
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {PROJECT_CATEGORIES.map((cat: string) => (
                          <SelectItem key={cat} value={cat}>
                            {cat.replace("-", " ").replace(/\b\w/g, (l: string) => l.toUpperCase())}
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
                name="order"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Display Order</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        max={999}
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>Sort order (1-999)</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="accentColor"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Accent Color</FormLabel>
                  <FormControl>
                    <AccentColorPicker
                      value={field.value as AccentColor}
                      onChange={field.onChange}
                      disabled={isSubmitting}
                    />
                  </FormControl>
                  <FormDescription>
                    Color theme for this project
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    value={field.value}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select status" />
                      </SelectTrigger>
                    </FormControl>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="maintenance">Maintenance</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                        <SelectItem value="archived">Archived</SelectItem>
                      </SelectContent>
                    </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="statusReason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Status Reason (Optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Explain why the status is set..."
                      className="resize-none"
                      rows={2}
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? "Saving..."
                  : isEditMode
                    ? "Update Project"
                    : "Create Project"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
