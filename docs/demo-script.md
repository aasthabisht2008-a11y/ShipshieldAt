# ShipShield — 5-Minute Codegeist 2026 Demo Script

> **Pre-demo note:** Explicitly clarify whether you are demonstrating in **Live Atlassian Forge Mode** (inside Jira Cloud) or **Demo Mode** (`DEMO DATA — NOT LIVE ATLASSIAN DATA` banner visible).

---

### 0:00–0:40 — The Problem
- Show how engineering managers normally juggle Jira issues, Bitbucket PRs, CI pipelines, and Confluence release pages across separate tabs before every release cut.
- Introduce **ShipShield**: *"Know what's going to break before you ship."*

### 0:40–1:20 — Release Radar (`Overview`)
- Point out the top selector (`NOVA` / `NOVA 2.5.0`), assessment timestamp, and **100% Integration Coverage**.
- Highlight the **Readiness Hero**: `HOLD` decision driven by the **Critical Blocker Override** (`NOVA-412` + repeated failed pipeline `PIPE-904`), alongside the deterministic Readiness Score and separate Confidence metric.
- Switch briefly to `NOVA 2.5.1-rc1` or `NOVA 2.4.2` to show how ShipShield differentiates healthy `GO` releases from partial-coverage `INVESTIGATE` releases (never mistaking a Confluence `403` error for zero documentation risk).

### 1:20–2:10 — Risk Intelligence & Evidence Drawer
- Click the **Critical Risks** or **Failed Pipelines** summary card to jump into `Risk Intelligence`.
- Inspect the **Category Weight Cap** table (`25 / 15 / 15 / 15 / 15 / 10 / 5 = 100`).
- Click `NOVA-412` or `PR-189` to open the **Evidence Drawer**: point out `Verified Atlassian Record` vs `Inferred Gap`, confidence percentage, score contribution, and detection evidence lines.

### 2:10–3:00 — AI Release Analyst
- Navigate to **AI Analyst** and click `"Can we ship this release?"` followed by `"What changed since the previous assessment?"`.
- Walk through the 6-part evidence-grounded briefing (`Executive Summary`, `Release Decision`, `Main Risks`, `Supporting Evidence`, `Recommended Actions`, `Confidence & Missing Information`).

### 3:00–4:00 — Fix Planner & Human-Confirmed Remediation
- Open **Fix Planner** showing ranked remediation steps (`#1 Resolve critical blocker NOVA-412`).
- Click **Preview & Create Jira Task** to open the confirmation modal.
- Emphasize safety: ShipShield never writes automatically; review fields, click **Confirm & Create Jira Issue**, and inspect the **Audit Log** entry below.

### 4:00–4:40 — Rovo Release Guardian & MCP
- Highlight the **ShipShield Release Guardian** `rovo:agent` and `rovo:mcp` configuration (`get-release-health`, `get-release-risks`, `investigate-risk`, `generate-fix-plan`, `get-release-evidence`, and confirmation-gated `create-remediation-task`).
- If presenting from a live Rovo-enabled site, ask Release Guardian in Rovo Chat: *"Can we ship NOVA 2.5.0 right now?"*

### 4:40–5:00 — Outcome
- Summarize: Deterministic, explainable scoring + honest missing-data handling + Atlassian-native Forge + Rovo workflows = confident release decisions in seconds.
