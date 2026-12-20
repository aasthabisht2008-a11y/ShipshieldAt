# Deterministic Risk Scoring Model

ShipShield intentionally avoids opaque LLM-generated scores. All readiness scores are produced by `src/backend/engine/risk-engine.ts` and `src/backend/engine/scoring.ts`.

## Category Weights (Total Max = 100)

| Risk Category | Max Points | Signal Sources |
|---|---:|---|
| Critical unresolved bugs | 25 | Unresolved `Bug` issues with `Highest`/`Blocker`/`Critical` priority or blocker labels |
| High-priority unresolved bugs | 15 | Unresolved `Bug` issues with `High`/`P1`/`Major` priority |
| Blocked dependencies | 15 | Unresolved inward `Blocks` issue links and DFS-detected circular dependency chains |
| Risky pull requests | 15 | Open/stale (`>= 48h`) PRs targeting release branches or linked to release issues |
| Failed pipelines | 15 | Failed CI builds, weighted higher for repeated failures or `release/*` branches |
| Missing review evidence | 10 | Open PRs with `reviewDataAvailable === true` below required approval count |
| Documentation inconsistencies | 5 | Missing expected Confluence docs, stale docs (`> 14d`), or version identifier mismatches |
| **TOTAL** | **100** | |

## Formula & Decision Bands

- `Risk Score = min(100, sum(cappedCategoryPoints))`
- `Readiness Score = 100 - Risk Score`

| Readiness Score | Decision |
|---|---|
| 80–100 | `GO` (downgraded to `INVESTIGATE` if `>= 3` categories lack evidence) |
| 60–79 | `INVESTIGATE` |
| 0–59 | `HOLD` |

### Critical Blocker Override

Any **confirmed critical blocker** (`isCriticalBlocker === true`, e.g., an unresolved critical bug or repeated failed pipeline on a release branch) forces **`HOLD`** regardless of the numeric readiness score.

### Missing Data Guardrail

Missing data is **never** treated as zero risk:
- If Jira data cannot be retrieved (`disconnected`, `permission_denied`, `error`), `readinessScore` and `riskScore` return `null` and `decision` is `INCOMPLETE`.
- Integration Coverage (`45% Jira + 35% Bitbucket + 20% Confluence`) and Assessment Confidence are tracked separately from Readiness Score.
- Review checks are never inferred when `reviewDataAvailable === false`.

## Known Limitations

- Category weights are static defaults rather than ML-calibrated per team velocity.
- Conservative Confluence CQL search may miss pages whose titles do not mention the release version or project key.
- Bitbucket branch/PR coverage inside a Jira Forge app relies on Jira Development Information links (`NOVA-412` style keys in branch/PR names).
