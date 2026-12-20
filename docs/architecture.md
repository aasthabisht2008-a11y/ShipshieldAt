# ShipShield Architecture

ShipShield separates **UI presentation**, **Atlassian API retrieval**, **data normalization**, **deterministic risk scoring**, **human-confirmed remediation**, and **persistence** into decoupled TypeScript modules compatible with Atlassian Forge Custom UI and `nodejs22.x` functions.

```mermaid
flowchart LR
    UI["Forge Custom UI\n(React + @forge/bridge + Recharts)"] -->|invoke()| RES["@forge/resolver\nsrc/backend/index.ts"]
    ROVO["Atlassian Rovo Agent & MCP\n(ShipShield Release Guardian)"] -->|action handlers| ROVO_ACT["src/backend/rovo/actions.ts"]

    RES --> SVC["Release Assessment Service"]
    ROVO_ACT --> SVC

    SVC --> JIRA["Jira REST v3 Client\n(/rest/api/3/search/jql)"]
    SVC --> BB["Bitbucket status\n(unsupported until separate integration)"]
    SVC --> CONF["Confluence CQL Client\n(/wiki/rest/api/content/search)"]

    JIRA --> NORM["Normalization Engine"]
    BB --> NORM
    CONF --> NORM

    NORM --> ENGINE["Deterministic Risk Engine\n(scoring.ts + evidence.ts)"]
    ENGINE --> KVS["@forge/kvs\n(Assessments, History, Audit, Settings)"]

    RES --> REM["Confirmation-Gated Remediation\n(remediationService.ts)"]
    ROVO_ACT --> REM
    REM -->|confirmed === true| JIRA
```

## Runtime Modes

1. **Live Forge Runtime**: Inside Jira Cloud (`jira:projectPage` / `jira:globalPage`), `src/ui/services/forgeBridgeClient.ts` detects `@forge/bridge` `view.getContext()` and routes all calls through `invoke(...)` to Forge serverless resolvers executing with `api.asUser()`.
2. **Standalone Preview / Demo Mode**: Outside an Atlassian iframe (e.g., `localhost:3000` or when Demo Mode is explicitly selected), the UI invokes the exact same TypeScript deterministic engine (`evaluateReleaseRisk`, `generateRemediationPlan`, `answerReleaseQuestion`) against `src/shared/fixtures/novaDemoData.ts`, displaying a persistent `DEMO DATA — NOT LIVE ATLASSIAN DATA` banner.
