import Link from "next/link"
import { FileSearch } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Card className="w-full max-w-lg border-border/60">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <FileSearch className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
            Auth Page Missing
          </p>
          <CardTitle className="text-2xl sm:text-3xl">This sign-in page does not exist</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground sm:text-base">
            The authentication route you requested is not available.
          </p>
          <Button asChild>
            <Link href="/auth/login">Back to Login</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
