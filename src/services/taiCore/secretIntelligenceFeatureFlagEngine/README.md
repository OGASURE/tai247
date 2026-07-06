# W31 — Secret Intelligence Feature Flag Engine

The Feature Flag Engine is the centralized feature management system of the entire TAI Operating System.

Every feature, experiment, rollout, beta release, country rollout,
tenant rollout, partner rollout, AI capability rollout,
runtime switch, pricing switch and emergency kill switch must be
managed here.

No feature should be enabled or disabled anywhere else.

## Files

- `constants.js` — Enums and constants
- `helpers.js` — Utility functions
- `storage.js` — Registry I/O, cache, atomic writes
- `validation.js` — Feature validation with strict/lenient modes
- `featureFlag.js` — Feature normalization, audit, indexes
- `registry.js` — CRUD operations + enable/disable/toggle/evaluate
- `certification.js` — Certification functions
- `search.js` — Index-based search
- `graph.js` — Dependency graph (feature edges + external references)
- `discovery.js` — Discovery API
- `dashboard.js` — Dashboard generation
- `report.js` — Report generation
- `stats.js` — Statistics, summary, health
- `registryManagement.js` — Export, import, backup, restore
- `seeds.js` — Seed features
- `index.js` — Public facade

## Registry Location

`docs/secret-intelligence/w31-feature-flags/feature-flags.json`

## Version

1.0.0
