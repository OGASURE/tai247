# W28 — Secret Intelligence Tool Registry Engine

The Tool Registry Engine is the canonical registry of executable tools available to TAI.

## What is a Tool?

A **tool** is an executable unit that capabilities, agents, workflows, products, and AI employees can invoke.

**Difference from other concepts:**
- **Capability** — What the system can do (declarative)
- **Tool** — How the system does it (executable)
- **Agent** — Who orchestrates tools (persona)
- **Package** — How tools are distributed (installable)

## Purpose

- Register and discover executable tools
- Track tool metadata (input/output schemas, dependencies)
- Manage certification levels (internal, certified, experimental, community)
- Integrate with W27 Capability Registry via capability references
- Provide audit trail for all changes
- Generate registry reports and dashboards

## Certification System

Tools can be certified to indicate trust level:

| Level | Purpose |
|-------|---------|
| **internal** | Core TAI tools (highest trust) |
| **certified** | Verified by TAI for production use |
| **experimental** | In development, use with caution |
| **community** | Community-contributed |
| **deprecated** | No longer recommended |

## Integration

This engine integrates with:
- W27 Capability Registry (via capability references)
- W17 Certification Engine (via certification metadata)
- W19 Observability Engine (via metrics delegation)
- W20 Evolution Engine (via versioning)
- W23 Simulation Lab (via simulation metadata)
- W24 Explainability Engine (via explainability metadata)

## Files

- `index.js` — Main engine implementation
- `README.md` — This file
- Tool registry stored at `docs/secret-intelligence/w28-tool-registry/tool-registry.json`

## Dashboard & Reports

| File | Purpose |
|------|---------|
| `tool-registry.json` | Canonical registry of all tools |
| `tool-dashboard.json` | Summary dashboard metrics |
| `tool-report.json` | Detailed architectural report |

## Public Exports

- CRUD: `registerTool`, `updateTool`, `removeTool`, `getTool`, `listTools`
- Certification: `certifyTool`, `decertifyTool`, `isCertified`, `listCertifiedTools`
- Search: `findByCategory`, `findByCapability`, `findByCertificationLevel`, etc.
- Dependency Graph: `buildDependencyGraph`, `getDependencies`, `detectCircularDependencies`
- Discovery: `discoverTools`, `discoverByTool`, `discoverByCapability`
- Registry Management: `exportRegistry`, `importRegistry`, `backupRegistry`, `restoreRegistry`
- Dashboard & Reports: `dashboard`, `report`, `writeReport`
- Statistics: `statistics`, `summary`, `health`

## Version

1.0.0
