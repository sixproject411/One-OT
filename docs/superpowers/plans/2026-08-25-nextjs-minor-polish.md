# Next.js Minor Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add production metadata and baseline static security headers without changing application behavior.

**Architecture:** Keep global document metadata and viewport configuration in `app/layout.tsx`. Add static, deployment-agnostic browser security headers in `next.config.ts`; intentionally defer CSP because Firebase, Sentry, and external provider requirements need a dedicated allowlist audit.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Sentry.

## Global Constraints

- Production origin is `https://upapdn.homes`.
- Do not add CSP in this change.
- Do not alter Firebase, Sentry, or dashboard runtime behavior.
- No test runner exists; verify with `pnpm lint`, `npx tsc --noEmit`, and `pnpm build`.

---

### Task 1: Production document metadata

**Files:**
- Modify: `app/layout.tsx:1-84`
- Create: `components/dev/react-grab.tsx`
- Modify: `app/(dashboard)/about/page.tsx:27-30`

**Interfaces:**
- Produces: Root `Metadata` and `Viewport` exports consumed by Next.js App Router.

- [ ] **Step 1: Update root metadata and viewport**

Replace generic metadata with the production origin, Indonesian description, default/title template, Open Graph, Twitter card, and theme colors. Set `<html lang="id">`.

```ts
export const metadata: Metadata = {
  metadataBase: new URL("https://upapdn.homes"),
  title: {
    default: "OT-UPA Insight",
    template: "%s | OT-UPA Insight",
  },
  description: "Portal pemantauan IoT dan manajemen produksi PT Ultra Prima Abadi (OT Group) Pandaan.",
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "OT-UPA Insight",
    title: "OT-UPA Insight",
    description: "Portal pemantauan IoT dan manajemen produksi PT Ultra Prima Abadi (OT Group) Pandaan.",
    url: "/",
  },
  twitter: { card: "summary" },
}
```

Create a client-only development loader using `useEffect(() => { void import("react-grab") }, [])`; render it from the root layout only when `NODE_ENV === "development"`. Remove the external `unpkg.com` script. Change the About page title to `Tentang` so the root title template does not duplicate the site name.

- [ ] **Step 2: Verify static typing**

Run: `npx tsc --noEmit`

Expected: exit code 0.

### Task 2: Baseline browser security headers

**Files:**
- Modify: `next.config.ts:4-6`

**Interfaces:**
- Produces: `headers()` Next.js configuration applied to every route.

- [ ] **Step 1: Add static headers**

Add `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `X-DNS-Prefetch-Control: on`, and a deny-by-default `Permissions-Policy` for camera, microphone, geolocation, payment, and USB.

- [ ] **Step 2: Verify production build**

Run: `pnpm build`

Expected: Next.js production build completes successfully.

### Task 3: Verify release artifacts

**Files:**
- No source changes.

- [ ] **Step 1: Run lint**

Run: `pnpm lint`

Expected: exit code 0.

- [ ] **Step 2: Inspect generated metadata and headers**

Run a production server and request `/` with `curl -I`; confirm all six headers. Inspect rendered document metadata in browser or generated output.
