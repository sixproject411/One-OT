export const PWA_PRECACHE_PATHS = [
  "/offline",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon-180.png",
] as const

export function isNextInternalRequest(request: Pick<Request, "headers" | "url">): boolean {
  return (
    request.headers.get("Accept")?.includes("text/x-component") === true ||
    request.headers.has("RSC") ||
    request.headers.has("Next-Router-State-Tree") ||
    new URL(request.url).pathname.startsWith("/_next/data/")
  )
}
