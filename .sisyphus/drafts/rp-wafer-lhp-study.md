# Draft: RP Wafer & LHP Study

## Requirements (confirmed)
- Study `preset rp wafer awal`, `rp wafer update`, and `lhp` end to end in `features/production-flow/`
- Cover the flow from input, preset, data recap, and data processing

## Technical Decisions
- Focus the study strictly inside `features/production-flow/`
- Use repo-grounded exploration before presenting conclusions

## Research Findings
- `features/production-flow/AGENTS.md`: input config is centralized in `input/config.ts`; production-flow business logic/output shape should not be changed during analysis work

## Open Questions
- None yet

## Scope Boundaries
- INCLUDE: input entry points, preset/config definitions, recap/output layers, transformation and processing flow
- EXCLUDE: implementation changes outside planning artifacts
