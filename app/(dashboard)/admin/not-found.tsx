import Link from "next/link"
import { FileSearch } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function NotFound() {
  return (
    <Card className="mx-auto mt-16 max-w-2xl border-border/60">
      <CardHeader className="items-center text-center">
        <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <FileSearch className="h-6 w-6" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
          Admin Resource Missing
        </p>
        <CardTitle className="text-2xl sm:text-3xl">This admin page is unavailable</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-center">
        <p className="text-sm text-muted-foreground sm:text-base">
          We could not find the admin resource you were trying to open.
        </p>
        <Button asChild>
          <Link href="/admin/projects">Back to Admin</Link>
        </Button>
      </CardContent>
    </Card>
  )
}
