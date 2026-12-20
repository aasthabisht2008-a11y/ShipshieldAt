# Atlassian Integrations & Platform Constraints

## 1. Jira Cloud (`src/backend/integrations/jira/jiraClient.ts`)

- **Status**: Implemented against live `@forge/api` (`api.asUser().requestJira`); tested with unit mocks/normalization fixtures (not yet tested against a live Atlassian tenant from this sandbox).
- **Endpoints Used**:
  - `GET /rest/api/3/project/search` (paginated)
  - `GET /rest/api/3/project/{projectKey}/version` (paginated, excludes archived)
  - `POST /rest/api/3/search/jql` (current non-deprecated enhanced JQL search using `nextPageToken` continuation)
  - `POST /rest/api/3/issue` and `POST /rest/api/3/issueLink` (executed **only** when `confirmed === true`)
- **Error Handling**: Classifies `401`/`403` (`permission_denied`), `429` (`Retry-After` backoff), `404`, and truncated pagination honestly.

## 2. Bitbucket Cloud (`src/backend/integrations/bitbucket/bitbucketClient.ts`)

- **Integration path**: Direct Bitbucket Cloud REST API 2.0 calls from the Forge backend using a dedicated, least-privilege Bitbucket API token. This does not add Bitbucket workspace OAuth scopes to the Forge manifest, so it avoids combining Bitbucket workspace scopes with Jira/Confluence site scopes.
- **Forge egress requirement**: `manifest.yml` must allow `https://api.bitbucket.org` under `permissions.external.fetch.backend`. Deploy the manifest change and upgrade the installed app.
- **Authentication**: HTTP Basic authentication using the Atlassian account email associated with the token as the username and the Bitbucket API token as the password.
- **Required token permissions**:
  - Repository: **Read** (`read:repository:bitbucket`) for the initial repository lookup.
  - Pull requests: **Read** (`read:pullrequest:bitbucket`) for PRs and reviewer/participant data.
  - Pipelines: **Read** (`read:pipeline:bitbucket`) for pipeline runs.
  - The token owner must also have access to every configured repository. If the token is workspace-restricted, include the target workspace.
- **Runtime configuration (per installation)**: Each Atlassian site connects its own Bitbucket in **ShipShield → Settings → Bitbucket Cloud connection** (workspace ID, repository names, Atlassian account email, API token). Workspace, repositories, and email are saved in Forge storage for that installation; the token is saved with Forge secret storage (`kvs.setSecret`) and is never returned to the browser. No Forge environment variables are used, so a developer's token is never shared with other installations. The connection is optional: without it ShipShield reports Bitbucket as "not connected" and scores from Jira and Confluence.
- **Error diagnostics**: HTTP 401 means authentication/expiry/email mismatch. HTTP 403 identifies the endpoint and the scope likely missing. HTTP 404 usually means the workspace/repository slug is wrong or inaccessible.
- **Data matching**: PRs are associated with Jira release issues when the Jira issue key appears in the PR title, description, or source branch. Pipeline results are collected for configured repositories; they are not automatically attributed to a specific Jira issue unless the data contains a matching association.
- **Important limitation**: This is a user-token integration. Credentials are per installation, but any user who can open ShipShield can replace or delete the saved connection. For a multi-customer Marketplace app, replace it with a proper customer authorization (OAuth) flow or an admin-only configuration step.

## 3. Confluence Cloud (`src/backend/integrations/confluence/confluenceClient.ts`)

- **Endpoint Used**: `GET /wiki/rest/api/content/search?cql=...&expand=space,version,body.view`
- **Behavior**: Conservative CQL matching release version and documentation keywords (`release`, `test`, `known`, `deploy`), verifying document freshness and version identifier consistency without inventing relationships.

## 4. Atlassian Rovo Agent & Rovo MCP (`manifest.yml` & `src/backend/rovo/actions.ts`)

- **`rovo:agent`**: `shipshield-release-guardian` ("ShipShield Release Guardian") wired to 6 `action` modules (`get-release-health`, `get-release-risks`, `investigate-risk`, `generate-fix-plan`, `get-release-evidence`, `create-remediation-task`).
- **`rovo:mcp`**: `shipshield-mcp` paired with mandatory `app.rovo` discovery metadata, exposing the 5 read-only intelligence actions as MCP tools while keeping write actions confirmation-gated.
- **Verification Note**: Manifest schema follows official Forge `rovo:agent`, `action`, and `rovo:mcp` specifications; live Rovo Studio / Jira Rovo execution requires `forge deploy` onto an Atlassian site with Rovo enabled.
