# ShipShield Privacy Policy

_Last updated: December 20, 2026_

ShipShield is an Atlassian Forge app that scores the readiness of a software release. It is built by Aastha Bisht (independent developer). Contact: aasthabisht2008@gmail.com

## What ShipShield reads
When a user runs an assessment, ShipShield reads from the Atlassian site where it is installed:
- **Jira:** issues in a release version (key, summary, status, priority, issue type, labels, fix versions, issue links, and the assignee's display name).
- **Confluence:** page titles, spaces, and metadata used for release-document checks.
- **Bitbucket Cloud (optional):** pull request and pipeline metadata for the repositories the site chooses to connect.

## What ShipShield stores
All data is stored in Atlassian-hosted Forge storage, separately for each installation (Atlassian site). It is not copied to any server run by the developer.
- Release assessments, assessment history, and project settings.
- An audit log of actions (assessment runs, remediation tasks, settings changes) including the Atlassian account ID of the user who performed the action.
- The optional Bitbucket connection (workspace, repository names, email) and, in Forge secret storage, the Bitbucket API token. The token is never shown again after it is saved.

## Who receives data
ShipShield does not send data to any third party and does not use data to train AI models. The only outside service it calls is the Bitbucket Cloud API (api.bitbucket.org), and only after a user on that site connects Bitbucket with their own token.

## Retention and deletion
Data stays in Forge storage while the app is installed. Users can remove the Bitbucket connection and token at any time in Settings by choosing "Disconnect & delete token". Uninstalling the app removes its stored data under Atlassian's Forge platform policies.

## Your rights and contact
To ask about, correct, or delete data related to you, contact aasthabisht2008@gmail.com.
