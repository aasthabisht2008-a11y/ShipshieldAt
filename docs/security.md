# Security & Privacy Architecture

## Least-Privilege Forge Scopes

| Scope | Justification |
|---|---|
| `read:jira-work` | Retrieve projects, versions, release issues, statuses, priorities, and issue links |
| `write:jira-work` | Create user-confirmed Jira remediation tasks and link them to source issues |
| `read:jira-user` | Read assignee display names for remediation recommendations |
| `read:confluence-content.summary` | Inspect release notes, test plans, known issues, and runbooks |
| `read:confluence-space.summary` | Display Confluence space context for matched release docs |
| `search:confluence` | Execute conservative CQL release documentation searches |
| `storage:app` | Persist assessment snapshots, history, settings, and audit logs in `@forge/kvs` |

## Security Controls

1. **Permission-Aware Execution (`api.asUser()`)**: Jira and Confluence API calls execute in the acting Atlassian user's security context. ShipShield does not call Jira's unsupported legacy Dev-Status read endpoint or elevate to `asApp()` to bypass project or space permissions.
2. **No Secrets in Frontend**: All Atlassian REST calls and Forge storage operations execute strictly inside Forge backend serverless functions. Zero tokens or API keys are bundled in `dist/`.
3. **Human-Controlled Writes**: `executeConfirmedRemediation` enforces `confirmed === true` before calling `POST /rest/api/3/issue`. Both the Custom UI modal and the Rovo `create-remediation-task` action return a non-mutating preview when `confirmed !== true`.
4. **Input Validation & Injection Safety**: All Jira/Confluence URLs use `@forge/api`'s `route` tagged template literal; project keys are regex-validated; descriptions are encoded as structured Atlassian Document Format (ADF).
5. **Minimal Data Retention**: Only normalized assessment summaries, bounded history (latest 25 per version), and audit entries (latest 50 per project) are persisted in `@forge/kvs`.
6. **Per-Installation Secrets**: The optional Bitbucket API token is entered by the site's own user, saved with Forge secret storage (`kvs.setSecret`) scoped to that installation, and never returned to the UI (the UI only learns whether a token is saved). No developer credentials or Forge environment variables are used at runtime, so installations cannot see each other's data or the developer's.
