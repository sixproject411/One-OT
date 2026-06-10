import Link from "next/link"
import { FileSearch } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function NotFound() {
  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      <Card className="mx-auto mt-16 max-w-2xl border-border/60">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <FileSearch className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
            Help Resource Missing
          </p>
          <CardTitle className="text-2xl sm:text-3xl">This help page could not be found</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground sm:text-base">
            The support article or help resource you requested is not available.
          </p>
          <Button asChild>
            <Link href="/help">Back to Help</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
