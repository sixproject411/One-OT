export default function Loading() {
  return (
    <div className="min-h-screen space-y-6 px-4 pb-12 pt-6 sm:px-6 lg:px-10">
      <div className="h-20 animate-pulse rounded-xl bg-muted/40" />
      <div className="h-40 animate-pulse rounded-xl border bg-muted/40" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-xl border bg-muted/40" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="h-[360px] animate-pulse rounded-xl border bg-muted/40 lg:col-span-7" />
        <div className="h-[360px] animate-pulse rounded-xl border bg-muted/40 lg:col-span-5" />
      </div>
      <div className="h-96 animate-pulse rounded-xl border bg-muted/40" />
    </div>
  )
}
