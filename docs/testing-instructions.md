# Testing Instructions (Codegeist judges)

No account, password, or credentials are needed from the developer. Install the app on your own Atlassian site and sign in with your own Atlassian account.

## 1. Install
Open the installation link from the submission and install ShipShield on a Jira Cloud site (Jira Software; Confluence and Rovo are optional).

## 2. Open the app
- Project sidebar → **ShipShield Release Radar**, or
- **Apps → ShipShield** (global page).

## 3. See everything immediately (Demo Mode, no setup)
The app opens in **Demo Mode** with a `DEMO DATA — NOT LIVE ATLASSIAN DATA` banner. Explore Overview, Risk Intelligence (click a finding to open the Evidence Drawer), AI Analyst, Fix Planner (preview and confirm a remediation task), History, and Integrations. Writes are simulated in Demo Mode.

## 4. Test with your own Jira data (Live Mode)
1. In a Jira Software project, open **Releases** and create a version (for example `2.5.0`, unreleased).
2. Assign a few issues to it with **Fix version**: one `Highest` priority Bug, one or two `High` Bugs, and a Story linked with **is blocked by** to an open issue.
3. In ShipShield → **Settings**, set **Data Source Mode** to **Live Atlassian Forge Mode**, then click **Refresh Assessment**.
4. Optionally create a Confluence page titled `<version> Release Notes` to see documentation checks.

## 5. (Optional) Connect your own Bitbucket
Bitbucket is optional; without it the release is scored from Jira and Confluence and Bitbucket shows as "not connected".
1. Create a read-only token at id.atlassian.com → Security → API tokens → **Create API token with scopes** → Bitbucket: Repositories Read, Pull requests Read, Pipelines Read.
2. ShipShield → **Settings → Bitbucket Cloud connection**: enter workspace ID, repository names, the Atlassian email that owns the token, and the token. Click **Save & test connection**.
3. Name branches or pull requests with Jira issue keys (for example `feature/NOVA-12-fix`) so they link to release issues.

The token is saved for your site only in Forge secret storage and is never shown again. **Disconnect & delete token** removes it.

## 6. Rovo (optional)
On a site with Rovo enabled, ask the **ShipShield Release Guardian** agent: "Can we ship 2.5.0 right now?"
