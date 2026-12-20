import { useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type { ProposedJiraIssue, RemediationAction } from '../../shared/types/release';

export function RemediationConfirmModal({
  action,
  isDemoMode,
  submitting,
  onCancel,
  onConfirm,
}: {
  action: RemediationAction | null;
  isDemoMode: boolean;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (actionId: string, editedDraft: ProposedJiraIssue) => void;
}) {
  const [summary, setSummary] = useState(action?.proposedJiraIssue.summary ?? '');
  const [description, setDescription] = useState(
    action?.proposedJiraIssue.description ?? ''
  );
  const [priority, setPriority] = useState<ProposedJiraIssue['priority']>(
    action?.proposedJiraIssue.priority ?? 'High'
  );
  const [issueType, setIssueType] = useState<ProposedJiraIssue['issueType']>(
    action?.proposedJiraIssue.issueType ?? 'Task'
  );

  if (!action) return null;

  const draft: ProposedJiraIssue = {
    ...action.proposedJiraIssue,
    summary,
    description,
    priority,
    issueType,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101828]/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-remediation-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h2
              id="confirm-remediation-title"
              className="text-base font-semibold text-[#172033]"
            >
              Confirm Jira Remediation Issue Creation
            </h2>
            <p className="text-xs text-[#667085] mt-0.5">
              ShipShield never writes to Jira automatically. Review and approve the proposed issue below.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="p-1.5 rounded text-[#667085] hover:text-[#172033] hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          {isDemoMode && (
            <div className="flex items-start gap-2.5 p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <span>
                Demo Mode active: Confirming will simulate Jira issue creation locally and record an audit entry without modifying a live Atlassian site.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475467] mb-1">
                Target Project
              </label>
              <div className="px-3 py-2 rounded-md border border-slate-200 bg-slate-50 text-sm font-mono text-[#172033]">
                {draft.projectKey}
              </div>
            </div>
            <div>
              <label
                htmlFor="rem-issue-type"
                className="block text-xs font-medium text-[#475467] mb-1"
              >
                Issue Type
              </label>
              <select
                id="rem-issue-type"
                value={issueType}
                onChange={(e) => setIssueType(e.target.value as ProposedJiraIssue['issueType'])}
                className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm text-[#172033] bg-white"
              >
                <option value="Task">Task</option>
                <option value="Bug">Bug</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="rem-priority"
                className="block text-xs font-medium text-[#475467] mb-1"
              >
                Priority
              </label>
              <select
                id="rem-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as ProposedJiraIssue['priority'])}
                className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm text-[#172033] bg-white"
              >
                <option value="Highest">Highest</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="rem-summary"
              className="block text-xs font-medium text-[#475467] mb-1"
            >
              Proposed Summary
            </label>
            <input
              id="rem-summary"
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm text-[#172033]"
            />
          </div>

          <div>
            <label
              htmlFor="rem-description"
              className="block text-xs font-medium text-[#475467] mb-1"
            >
              Proposed Description & Supporting Evidence
            </label>
            <textarea
              id="rem-description"
              rows={7}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs font-mono text-[#172033] leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#667085] pt-1">
            <span>
              Related source:{' '}
              <strong className="font-mono text-[#172033]">{action.relatedSourceId}</strong>
            </span>
            {draft.suggestedAssignee && (
              <span>
                Suggested assignee:{' '}
                <strong className="text-[#172033]">{draft.suggestedAssignee}</strong>
              </span>
            )}
            <span>
              Expected benefit: <strong className="text-[#16A34A]">{action.expectedBenefit}</strong>
            </span>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#172033] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || !summary.trim()}
            onClick={() => onConfirm(action.id, draft)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{submitting ? 'Creating Issue...' : 'Confirm & Create Jira Issue'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
