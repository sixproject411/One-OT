# App Icons and Manifest Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add branded OT-UPA icon assets and typed Next.js web manifest metadata without adding offline or installation behavior.

**Architecture:** Raster PNG assets live in `public/icons/` and are generated from approved SVG source using local Playwright. `app/manifest.ts` describes these assets through `MetadataRoute.Manifest`; root metadata references manifest and browser/Apple icons.

**Tech Stack:** Next.js 16.1.3 App Router, TypeScript strict, Playwright, Pillow, pnpm.

## Global Constraints

- Use approved `docs/logo/OT_Group_(2022).svg`; preserve its navy and orange artwork.
- Icon canvases are opaque white, square PNGs; no production dependency added.
- Scope excludes service workers, offline behavior, installation button, and installation dialog.
- Use `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` before completion.

---

### Task 1: Create Branded Icon Assets

**Files:**
- Create: `public/icons/icon-192.png`
- Create: `public/icons/icon-512.png`
- Create: `public/icons/icon-maskable-512.png`
- Create: `public/icons/apple-touch-icon-180.png`
- Create: `app/icon.svg`
- Source: `docs/logo/OT_Group_(2022).svg`

**Interfaces:**
- Produces PNG assets for `app/manifest.ts` and `app/layout.tsx`.

- [ ] **Step 1: Write failing asset checks**

Run:

```bash
python3 -c "from pathlib import Path; assert all(Path(p).is_file() for p in ['public/icons/icon-192.png','public/icons/icon-512.png','public/icons/icon-maskable-512.png','public/icons/apple-touch-icon-180.png','app/icon.svg'])"
```

Expected: `AssertionError` before assets exist.

- [ ] **Step 2: Generate icons from SVG**

Use headless Playwright to render a white square HTML canvas containing SVG via `<img>`, centered with 18% inset for standard/Apple icons and 30% inset for maskable. Export exact 192, 512, and 180px PNG files. Copy SVG source to `app/icon.svg`.

- [ ] **Step 3: Verify asset checks pass**

Run:

```bash
python3 -c "from PIL import Image; expected={'public/icons/icon-192.png':(192,192),'public/icons/icon-512.png':(512,512),'public/icons/icon-maskable-512.png':(512,512),'public/icons/apple-touch-icon-180.png':(180,180)}; verify=lambda path,size:(lambda image:image.size==size and image.getpixel((0,0))==(255,255,255,255))(Image.open(path).convert('RGBA')); assert all(verify(path,size) for path,size in expected.items())"
```

Expected: exit 0; every image has exact dimensions and opaque white corner pixel.

### Task 2: Add Typed Manifest and Root Metadata

**Files:**
- Create: `app/manifest.ts`
- Modify: `app/layout.tsx:34-54`

**Interfaces:**
- Consumes icon paths from Task 1.
- Produces `/manifest.webmanifest` with `MetadataRoute.Manifest`.

- [ ] **Step 1: Write failing type check**

Run:

```bash
npx tsc --noEmit
```

Expected before implementation: no `app/manifest.ts`; document expected metadata additions through code review rather than adding test-only production code.

- [ ] **Step 2: Implement minimal typed metadata**

Create:

```ts
import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OT-UPA Insight - PT Ultra Prima Abadi",
    short_name: "OT-UPA",
    start_url: "/",
    id: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#17335A",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
```

Add `manifest` and `icons` to root `metadata`, retaining existing title, description, Open Graph, Twitter, and viewport values.

- [ ] **Step 3: Verify type check passes**

Run: `npx tsc --noEmit`

Expected: exit 0.

### Task 3: Verify Delivery

**Files:**
- Verify: `public/icons/*`, `app/icon.svg`, `app/manifest.ts`, `app/layout.tsx`

- [ ] **Step 1: Verify raster output**

Run Pillow assertion for exact dimensions and opaque white corner pixels.

- [ ] **Step 2: Verify build outputs**

Run:

```bash
pnpm lint
npx tsc --noEmit
pnpm build
```

Expected: each command exits 0.

- [ ] **Step 3: Verify manifest route**

Start dev server, fetch `http://localhost:3113/manifest.webmanifest`, and assert JSON declares three icon entries pointing to existing PNG paths.
