# W29 — Secret Intelligence Agent Registry Engine

The Agent Registry Engine is the canonical registry of AI employees/agents available inside TAI.

## Files

- `constants.js` — Enums and constants
- `helpers.js` — Utility functions
- `storage.js` — Registry I/O, cache, atomic writes
- `validation.js` — Agent validation with strict/lenient modes
- `agent.js` — Agent normalization, audit, indexes
- `registry.js` — CRUD operations
- `certification.js` — Certification functions
- `search.js` — Index-based search
- `graph.js` — Dependency graph (agent edges + external references)
- `discovery.js` — Discovery API
- `dashboard.js` — Dashboard generation
- `report.js` — Report generation
- `stats.js` — Statistics, summary, health
- `registryManagement.js` — Export, import, backup, restore
- `seeds.js` — Seed agents
- `index.js` — Public facade

## Registry Location

`docs/secret-intelligence/w29-agent-registry/agent-registry.json`

## Version

1.0.0
