# APAR Tutorial Video Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a fast, playable YouTube APAR tutorial to `/apar/[aparId]`.

**Architecture:** Store fixed video ID and safe YouTube URLs in APAR constants. Public client renders a thumbnail facade, replacing it with privacy-enhanced YouTube iframe only after click.

**Tech Stack:** Next.js 16, React 19, Tailwind CSS, node:test.

## Global Constraints

- No new dependency.
- Video ID `JC5p2rNqx9c`; source Pemadam Jakarta.
- Use `youtube-nocookie.com`; thumbnail/player only load after user intent.
- Keep APAR QR encoding and field actions unchanged.

---

### Task 1: Tutorial URL contract

**Files:**
- Modify: `features/apar-management/model/apar-rules.test.ts`
- Modify: `features/apar-management/model/constants.ts`

- [ ] Add failing test for tutorial ID plus watch, thumbnail, and nocookie embed URLs.
- [ ] Run focused test and observe missing export failure.
- [ ] Export ID, title, source, and URL helpers.
- [ ] Run focused test and observe pass.

### Task 2: Click-to-play public video

**Files:**
- Modify: `features/apar-management/ui/apar-public-client.tsx`

- [ ] Add `played` state.
- [ ] Add card above action buttons: thumbnail play button before click, responsive iframe after click, attribution and external link in both states.
- [ ] Set iframe `title`, `allow`, `allowFullScreen`, `loading="lazy"`, and nocookie source with autoplay.

### Task 3: Verify

- [ ] Run APAR rule test, lint, TypeScript check, build.
- [ ] Browser QA `/apar/01.01.01`: click play starts embedded video; external link opens YouTube.
