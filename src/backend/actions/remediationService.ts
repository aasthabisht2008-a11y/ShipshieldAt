import type { AuditLogEntry, ProposedJiraIssue } from '../../shared/types/release';
import { createConfirmedJiraIssue } from '../integrations/jira/jiraClient';
import { appendAuditLog } from '../storage/assessmentStore';

export interface RemediationExecutionRequest {
  actionId: string;
  draft: ProposedJiraIssue;
  confirmed: boolean;
  actorAccountId?: string;
  siteBaseUrl?: string;
}

export interface RemediationExecutionResult {
  status: 'PREVIEW_REQUIRED' | 'CREATED';
  actionId: string;
  preview: ProposedJiraIssue;
  createdJiraKey?: string;
  createdJiraUrl?: string;
  auditEntry?: AuditLogEntry;
  message: string;
}

/**
 * Enforces explicit human confirmation before writing any issue to Jira.
 * When `confirmed !== true`, returns a safe preview without side effects.
 */
export async function executeConfirmedRemediation(
  request: RemediationExecutionRequest
): Promise<RemediationExecutionResult> {
  if (!request.draft?.projectKey || !request.draft?.summary?.trim()) {
    throw new Error('Remediation draft must include a valid projectKey and summary.');
  }

  if (request.confirmed !== true) {
    return {
      status: 'PREVIEW_REQUIRED',
      actionId: request.actionId,
      preview: request.draft,
      message:
        'Explicit user confirmation is required before creating a Jira issue. Review the proposed fields and confirm.',
    };
  }

  const created = await createConfirmedJiraIssue(request.draft, request.siteBaseUrl);

  const auditEntry: AuditLogEntry = {
    id: `audit-${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: request.actorAccountId ?? 'forge-user',
    actionType: 'REMEDIATION_CREATED',
    projectKey: request.draft.projectKey,
    targetKey: created.key,
    summary: `Created ${request.draft.issueType} ${created.key}: ${request.draft.summary}`,
    confirmedByUser: true,
    isDemoData: false,
  };

  await appendAuditLog(auditEntry).catch(() => undefined);

  return {
    status: 'CREATED',
    actionId: request.actionId,
    preview: request.draft,
    createdJiraKey: created.key,
    createdJiraUrl: created.url,
    auditEntry,
    message: `Created Jira ${request.draft.issueType} ${created.key} after explicit user confirmation.`,
  };
}
