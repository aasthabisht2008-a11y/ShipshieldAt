# ShipShield — AI Release Intelligence

> **Tagline:** *Know what's going to break before you ship.*

ShipShield is an Atlassian Forge application for **Codegeist 2026** that gives software engineering teams unified, explainable release readiness intelligence across **Jira**, **Bitbucket Cloud REST API**, **Confluence**, and **Atlassian Rovo**.

---

## What ShipShield Does

1. **Release Radar Dashboard (`Overview` & `Releases`)**: Aggregates Jira project versions, unresolved bugs, dependency blockers, linked Bitbucket pull requests, CI builds, and Confluence release documentation into a single **Readiness Score (0–100)** and clear decision (`GO`, `INVESTIGATE`, `HOLD`, or `INCOMPLETE`).
2. **Deterministic Risk Engine**: Evaluates 7 capped risk categories (`Critical Bugs`, `High Bugs`, `Blocked Dependencies`, `Risky Pull Requests`, `Failed Pipelines`, `Missing Reviews`, `Documentation Inconsistencies`) with duplicate suppression, critical blocker override rules, and honest missing-data handling.
3. **Traceable Evidence Drawer**: Distinguishes **verified Atlassian records** from **inferred gaps**, displays confidence percentages, score contributions, and direct links to source records.
4. **AI Release Analyst & Rovo Release Guardian**: Answers natural-language readiness questions (`"Can we ship NOVA 2.5.0?"`, `"What are the critical blockers?"`) strictly grounded in verified assessment evidence, backed by `rovo:agent` and `rovo:mcp` actions in `manifest.yml`.
5. **Human-Controlled Fix Planner**: Ranks corrective actions and previews proposed Jira remediation tasks, requiring **explicit user confirmation** before writing to Jira.
6. **Assessment History & Audit Trail**: Persists historical readiness snapshots and remediation audit logs in Forge Key-Value Store (`@forge/kvs`).

---

## Technology Stack

- **Platform**: Atlassian Forge (`nodejs22.x` runtime)
- **Modules**: `jira:projectPage`, `jira:globalPage`, `rovo:agent`, `action`, `rovo:mcp`
- **Backend**: TypeScript, `@forge/resolver`, `@forge/api`, `@forge/kvs`
- **Frontend**: React 19, TypeScript, `@forge/bridge`, Tailwind CSS v4, Recharts, Lucide React
- **Testing & Tooling**: Vitest, Vite, `js-yaml` manifest validator

---

## Project Structure

```text
shipshield/
├── manifest.yml                      # Forge app manifest (Jira Custom UI, Rovo Agent, MCP, scopes)
├── package.json                      # Build, lint, test, and manifest validation scripts
├── vite.config.ts                    # Vite Custom UI bundler (base: './' for Forge CDN)
├── vitest.config.ts                  # Vitest test configuration
├── scripts/
│   └── validate-manifest.ts          # Structural manifest & scope validator
├── src/
│   ├── shared/
│   │   ├── types/release.ts          # Shared domain models
│   │   ├── constants/scoring.ts      # Deterministic weights & thresholds
│   │   └── fixtures/novaDemoData.ts  # Clearly-labeled NOVA 2.5.0 demo dataset
│   ├── backend/
│   │   ├── index.ts                  # Forge resolver entrypoint
│   │   ├── resolvers/                # @forge/resolver definitions
│   │   ├── services/                 # Assessment orchestration service
│   │   ├── integrations/             # Jira v3, Bitbucket Cloud REST API, Confluence CQL clients
│   │   ├── engine/                   # Pure deterministic risk, scoring, analyst & fix engine
│   │   ├── storage/                  # @forge/kvs persistence
│   │   ├── actions/                  # Confirmation-gated Jira write service
│   │   └── rovo/                     # Rovo Agent & Rovo MCP action handlers
│   └── ui/                           # React Custom UI (Release Radar, Analyst, Fix Planner, etc.)
├── tests/
│   ├── risk-engine/                  # Deterministic scoring & missing-data tests
│   └── integrations/                 # Normalization, confirmation gate, analyst & manifest tests
└── docs/
    ├── architecture.md
    ├── scoring-model.md
    ├── integrations.md
    ├── security.md
    ├── deployment.md
    └── demo-script.md
```

---

## Prerequisites (Windows)

1. **Node.js 22.x LTS** (matching Forge `nodejs22.x` runtime).
2. **Atlassian Cloud Developer Site** (free developer site with Jira Software + Confluence + Rovo enabled if testing Rovo).
3. **Atlassian Forge CLI**:

```powershell
npm install -g @forge/cli
forge --version
```

---

## Local Installation, Build, and Test (Windows PowerShell)

```powershell
# 1. Install dependencies
npm install

# 2. Type-check
npx tsc --noEmit

# 3. Run automated tests
npm test

# 4. Validate Forge manifest structure
npm run validate:manifest

# 5. Build Custom UI bundle into dist/
npm run build

# 6. Run local preview server (Demo Mode on http://localhost:3000)
npm run dev
```

---

## Forge Registration, Deployment & Installation (Windows PowerShell)

> **Note:** In standalone browser preview (`npm run dev`), ShipShield runs in clearly-labeled **DEMO DATA — NOT LIVE ATLASSIAN DATA** mode because `@forge/bridge` requires an Atlassian Cloud iframe. Follow these steps to deploy to a live Atlassian site:

```powershell
# 1. Authenticate with Atlassian (requires an Atlassian API token)
forge login

# 2. Register your unique App ID into manifest.yml (already registered in this repo; skip if the app ID exists)
# forge register

# 3. Build the React Custom UI bundle (`dist/`)
npm run build

# 4. Validate the Forge manifest with the official CLI
forge lint

# 5. Deploy to Forge development environment
forge deploy

# 6. Install onto your Atlassian Jira site (add --product confluence if desired)
forge install --product jira
```

For full walkthroughs, see:
- [`docs/deployment.md`](docs/deployment.md)
- [`docs/architecture.md`](docs/architecture.md)
- [`docs/scoring-model.md`](docs/scoring-model.md)
- [`docs/integrations.md`](docs/integrations.md)
- [`docs/security.md`](docs/security.md)
- [`docs/demo-script.md`](docs/demo-script.md)

---

## Troubleshooting

- **Bridge timeout / Demo Mode appears inside browser**: Normal outside an Atlassian Cloud iframe. Deploy with `forge deploy` and open ShipShield inside a Jira project page (`ShipShield Release Radar`).
- **`Manifest validation failed: Workspace scopes can not be used with site scopes`**: Do not add Bitbucket workspace OAuth scopes to this Jira/Confluence manifest. ShipShield accesses Bitbucket through the Bitbucket Cloud REST API using a separately scoped API token; see [`docs/integrations.md`](docs/integrations.md).
- **Bitbucket HTTP 401**: Check the Atlassian account email, token validity/expiry, and that the token belongs to that account. Re-enter them in Settings.
- **Bitbucket HTTP 403**: Check Repository Read, Pull requests Read, and Pipelines Read token permissions, workspace restrictions, and repository access.
- **Bitbucket egress blocked**: Ensure `https://api.bitbucket.org` is listed under `permissions.external.fetch.backend`, then deploy and upgrade the app.
- **Bitbucket shows "not connected"**: Bitbucket is optional and configured per site in **Settings → Bitbucket Cloud connection**. Enter workspace, repositories, email, and a read-only API token, then click **Save & test connection**.

---

## Testing ShipShield (for judges and reviewers)

See [`docs/testing-instructions.md`](docs/testing-instructions.md). In short: install the app, open **ShipShield** in Jira, and the full experience loads immediately in clearly labeled **Demo Mode** (NOVA 2.5.0 fixtures). To test your own data, create a Jira version with issues, switch to **Live Mode**, and optionally connect your own Bitbucket in **Settings** with a read-only token.

## Privacy

See [`PRIVACY.md`](PRIVACY.md).
