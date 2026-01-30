# Draft: init-deep (AGENTS.md hierarchy)

## Requirements (confirmed)
- User invoked `/init-deep` with maximize search effort and parallel agents/tools.
- Need to generate hierarchical AGENTS.md (root + scored subdirs) per provided workflow.

## Technical Decisions
- Use current repo structure (Next.js app + firmware + android) to drive AGENTS.md placement.
- LSP unavailable (typescript-language-server not installed) → rely on explore/grep/ast-grep + file structure.

## Research Findings
- Existing AGENTS.md at repo root with Next.js/TS/Tailwind/Firebase conventions.
- No top-level CI workflows; CI files exist only inside vendored firmware libraries.
- Test infra: no JS/TS test runner; firmware libs have CMake/Catch2 tests.
- App router structure: app/(dashboard), app/auth, app/api/health; route groups + dynamic segments.
- Components structure: admin/auth/dashboard/profile/projects/layout/ui domains.
- Large web UI hotspots: dashboard modules and admin tables/dialogs; firmware has many large vendored libs.
- Repo domains: web app, firmware, android, docs/scripts; generated dirs present (.next/out/node_modules).

## Open Questions
- Mode: update existing vs create-new regeneration?
- Max depth for AGENTS.md generation?
- Scope: web app only vs include firmware/android/docs/scripts?
- Exclusions: confirm ignoring generated/vendor dirs (node_modules/.next/out/firmware/Libraries)?

## Scope Boundaries
- INCLUDE: AGENTS.md files per chosen domains and depth.
- EXCLUDE: non-selected domains and generated/vendor directories.
