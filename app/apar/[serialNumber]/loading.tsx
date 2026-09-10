import { Skeleton } from "@/components/ui/skeleton"

export default function Loading() {
  return <main className="mx-auto w-full max-w-xl space-y-4 px-4 py-6"><Skeleton className="h-4 w-32" /><Skeleton className="h-72 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></main>
}
