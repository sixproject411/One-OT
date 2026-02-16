"use client"

import * as React from "react"
import { format } from "date-fns"
import { CalendarIcon, Plus, Trash2 } from "lucide-react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { DailyReportData } from "./dashboard"

const formSchema = z.object({
  line: z.string().min(1, "Line is required"),
  shift: z.string().min(1, "Shift is required"),
  date: z.date(),
  productName: z.string().min(1, "Product name is required"),
  targetPlan: z.number().min(0).or(z.nan()),
  actualOutput: z.number().min(0).or(z.nan()),
  wasteBB: z.string(),
  wasteAllu: z.string(),
  wasteKarton: z.string(),
  issues: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
    })
  ),
})

type FormValues = z.infer<typeof formSchema>

interface ProductionReportFormProps {
  data: DailyReportData
  onChange: (data: DailyReportData) => void
}

export function ProductionReportForm({ data, onChange }: ProductionReportFormProps) {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: data,
    mode: "onChange",
  })

  const { fields, append, remove } = useFieldArray({
    name: "issues",
    control: form.control,
  })

  React.useEffect(() => {
    const subscription = form.watch((value) => {
      const updatedData = {
        ...data,
        ...value,
        targetPlan: Number.isNaN(value?.targetPlan) ? 0 : (value?.targetPlan ?? 0),
        actualOutput: Number.isNaN(value?.actualOutput) ? 0 : (value?.actualOutput ?? 0),
        issues: (value?.issues || []).map((issue) => ({
          id: issue?.id || crypto.randomUUID(),
          text: issue?.text || "",
        })),
        date: value?.date ? new Date(value.date) : new Date(),
      } as DailyReportData

      onChange(updatedData)
    })

    return () => subscription.unsubscribe()
  }, [onChange, form, data])

  // Calculate achievement for display in form
  const plan = useWatch({ control: form.control, name: "targetPlan" }) || 0
  const actual = useWatch({ control: form.control, name: "actualOutput" }) || 0
  const achievement = plan > 0 ? Math.round((actual / plan) * 100) : 0

  return (
    <Form {...form}>
      <form className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          <FormField
            control={form.control}
            name="line"
            render={({ field }) => (
              <FormItem className="sm:col-span-1 md:col-span-1">
                <FormLabel>Line</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select Line" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {[...Array(25)].map((_, i) => (
                      <SelectItem key={i} value={`${i + 1}`}>
                        Line {i + 1}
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
            name="shift"
            render={({ field }) => (
              <FormItem className="sm:col-span-1 md:col-span-1">
                <FormLabel>Shift</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select Shift" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="1">Shift 1</SelectItem>
                    <SelectItem value="2">Shift 2</SelectItem>
                    <SelectItem value="3">Shift 3</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem className="sm:col-span-2 md:col-span-2">
                <FormLabel>Date</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant="outline"
                        className={cn(
                          "h-9 w-full justify-between px-3 text-left font-normal",
                          !field.value && "text-muted-foreground"
                        )}
                      >
                        {field.value ? (
                          format(field.value, "PP")
                        ) : (
                          <span>Pick a date</span>
                        )}
                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={field.value}
                      onSelect={field.onChange}
                      disabled={(date) =>
                        date > new Date() || date < new Date("1900-01-01")
                      }
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="productName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Product Name</FormLabel>
              <FormControl>
                <Input placeholder="e.g. WF VA Jar 240 g..." {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="targetPlan"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Target Plan (Qty)</FormLabel>
                <FormControl>
                  <Input 
                    type="number" 
                    className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    {...field} 
                    value={Number.isNaN(field.value) ? "" : field.value}
                    onChange={e => field.onChange(e.target.valueAsNumber)} 
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="actualOutput"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Actual Output (Qty)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    {...field}
                    value={Number.isNaN(field.value) ? "" : field.value}
                    onChange={(e) => field.onChange(e.target.valueAsNumber)}
                  />
                </FormControl>
                <p
                  className={cn(
                    "text-xs font-semibold",
                    achievement >= 100 ? "text-emerald-600" : "text-amber-600"
                  )}
                >
                  {achievement}% achieved
                </p>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <FormField
            control={form.control}
            name="wasteBB"
            render={({ field }) => (
              <FormItem>
                <FormLabel>BS BB (%)</FormLabel>
                <FormControl>
                  <Input placeholder="0" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="wasteAllu"
            render={({ field }) => (
              <FormItem>
                <FormLabel>BS Allu (%)</FormLabel>
                <FormControl>
                  <Input placeholder="0" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="wasteKarton"
            render={({ field }) => (
              <FormItem>
                <FormLabel>BS Karton (%)</FormLabel>
                <FormControl>
                  <Input placeholder="0" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <FormLabel className="text-base">Production Issues (Kendala)</FormLabel>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => append({ id: crypto.randomUUID(), text: "" })}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Issue
            </Button>
          </div>
          
          {fields.map((field, index) => (
            <div key={field.id} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-start gap-2 sm:gap-3">
              <div className="w-6 pt-2.5 text-center text-sm font-medium text-muted-foreground">
                {index + 1}.
              </div>
              <FormField
                control={form.control}
                name={`issues.${index}.text`}
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormControl>
                      <Textarea
                        placeholder="Describe the issue..."
                        className="min-h-[84px]"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-1 shrink-0 text-destructive hover:bg-destructive/10"
                onClick={() => remove(index)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          
          {fields.length === 0 && (
            <div className="rounded-lg border-2 border-dashed py-4 text-center text-sm text-muted-foreground">
              No issues recorded. Great job!
            </div>
          )}
        </div>
      </form>
    </Form>
  )
}
