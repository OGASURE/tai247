# W30 — Secret Intelligence Prompt Registry Engine

The Prompt Registry Engine is the canonical registry of every prompt inside TAI.

Every AI workflow in TAI eventually executes one or more registered prompts.

## Files

- `constants.js` — Enums and constants
- `helpers.js` — Utility functions
- `storage.js` — Registry I/O, cache, atomic writes
- `validation.js` — Prompt validation with strict/lenient modes
- `prompt.js` — Prompt normalization, audit, indexes
- `registry.js` — CRUD operations
- `certification.js` — Certification functions
- `search.js` — Index-based search
- `graph.js` — Dependency graph (prompt edges + external references)
- `discovery.js` — Discovery API
- `dashboard.js` — Dashboard generation
- `report.js` — Report generation
- `stats.js` — Statistics, summary, health
- `registryManagement.js` — Export, import, backup, restore
- `seeds.js` — Seed prompts
- `index.js` — Public facade

## Registry Location

`docs/secret-intelligence/w30-prompt-registry/prompt-registry.json`

## Version

1.0.0
