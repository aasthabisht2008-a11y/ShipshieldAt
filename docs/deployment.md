# Deployment Guide (Windows PowerShell)

## 1. Prerequisites

- Windows 10/11 with PowerShell 5.1+ or PowerShell 7+
- Node.js 22.x (`node -v` should show `v22.x`)
- Docker Desktop (only required if using `forge tunnel`)
- An Atlassian Cloud Developer site (`https://developer.atlassian.com/platform/forge/getting-started/`)
- Atlassian API Token (`https://id.atlassian.com/manage-profile/security/api-tokens`)

## 2. Install Forge CLI & Authenticate

```powershell
npm install -g @forge/cli
forge login
```

Enter your Atlassian account email and API token when prompted.

## 3. Install Dependencies & Build Locally

```powershell
npm install
npx tsc --noEmit
npm test
npm run validate:manifest
npm run build
```

Verify that `dist\index.html` and `dist\assets\` exist after `npm run build`.

## 4. Register, Lint & Deploy to Development

```powershell
# Assigns a real App ID in manifest.yml (run once)
forge register

# Run official Forge CLI manifest & bundle validation
forge lint

# Deploy backend functions + Custom UI dist/ bundle
forge deploy -e development

# Install onto your Jira Cloud site
forge install -e development --product jira
```

Optional: If you update `manifest.yml` scopes later, re-run:

```powershell
forge deploy -e development
forge install --upgrade -e development --product jira
```

## 5. Setting Up a Demo Site for Codegeist Judging

1. Create a Jira Software project (e.g., key `NOVA`, name `Nova Core Platform`).
2. Under **Releases**, create version `NOVA 2.5.0` (unreleased).
3. Add sample issues with `Fix version = NOVA 2.5.0`:
   - 1 unresolved `Highest` priority Bug (`blocker` label)
   - 1–2 unresolved `High` priority Bugs
   - 1 Story with an inward `is blocked by` link to an open issue
4. (Optional) Connect Bitbucket Cloud to Jira so branches/PRs mentioning issue keys populate Jira Development Information.
5. (Optional) Create a Confluence page titled `NOVA 2.5.0 Release Notes`.
6. Open **Project Settings / Sidebar -> ShipShield Release Radar**, switch to **Live Mode**, and click **Refresh Assessment**.

## 6. Configure Bitbucket Cloud (optional, per Jira site)

Bitbucket is configured inside the app, per Atlassian site. There are no Forge variables to set, and nothing to redeploy.

1. Create a Bitbucket API token for ShipShield: Atlassian Account **Security → Create and manage API tokens → Create API token with scopes**, select **Bitbucket**, and grant only:
   - **Repositories: Read** (`read:repository:bitbucket`)
   - **Pull requests: Read** (`read:pullrequest:bitbucket`)
   - **Pipelines: Read** (`read:pipeline:bitbucket`)
2. The token owner must have at least read access to every repository you list. If the token is workspace-restricted, include the target workspace.
3. In Jira open **ShipShield → Settings → Bitbucket Cloud connection**, enter the workspace ID, repository names, the Atlassian account email that owns the token, and the token, then click **Save & test connection**.
4. Switch **Data Source Mode** to Live and click **Refresh Assessment**.

The token is stored with Forge secret storage for this site only and is never displayed again. **Disconnect & delete token** removes it.

`https://api.bitbucket.org` must stay under `permissions.external.fetch.backend` in `manifest.yml` (it is already there). If you previously set `BITBUCKET_*` Forge variables, they are ignored; remove them with `forge variables unset <NAME> -e <environment>`.
