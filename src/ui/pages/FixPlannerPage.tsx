import { CheckCircle2, ClipboardCheck, ShieldCheck, Wrench } from 'lucide-react';
import type {
  AuditLogEntry,
  RemediationAction,
} from '../../shared/types/release';
import { SeverityIndicator } from '../components/StatusPrimitives';

export function FixPlannerPage({
  actions,
  auditLog,
  feedbackMessage,
  onPreviewAction,
}: {
  actions: RemediationAction[];
  auditLog: AuditLogEntry[];
  feedbackMessage: string | null;
  onPreviewAction: (action: RemediationAction) => void;
}) {
  return (
    <div className="space-y-6">
      {feedbackMessage && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 text-xs font-medium text-emerald-900 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#172033]">
              Prioritized Remediation Plan
            </h2>
            <p className="text-xs text-[#667085]">
              Ordered by blocker override status, severity, risk contribution, and confidence. Jira creation always requires explicit confirmation.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#172033]">
            <ShieldCheck className="w-4 h-4 text-[#6366F1]" aria-hidden="true" />
            <span>Human-confirmed writes only</span>
          </div>
        </div>

        {actions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#667085]">
            <CheckCircle2 className="w-8 h-8 text-[#16A34A] mx-auto mb-2" />
            No remediation actions are currently needed for this release.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {actions.map((action) => (
              <div
                key={action.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#667085]">
                    <span className="font-mono font-semibold text-[#172033]">
                      #{action.rank}
                    </span>
                    <SeverityIndicator severity={action.severity} />
                    <span className="font-mono text-[#172033]">
                      {action.relatedSourceId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Priority: {action.suggestedPriority}</span>
                    <span aria-hidden="true">·</span>
                    <span>Owner: {action.suggestedOwner}</span>
                  </div>

                  <h3 className="text-sm font-semibold text-[#172033]">{action.title}</h3>
                  <p className="text-xs text-[#475467] leading-relaxed">
                    {action.explanation}
                  </p>
                  <div className="text-xs text-[#16A34A] font-medium">
                    {action.expectedBenefit}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {action.status === 'created' && action.createdJiraKey ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-mono font-semibold text-[#16A34A]">
                      <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Created {action.createdJiraKey}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPreviewAction(action)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Preview & Create Jira Task</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Audit Log */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-[#172033]">
            Remediation & Assessment Audit Log
          </h3>
          <p className="text-xs text-[#667085]">
            Traceable record of release assessments and user-confirmed write actions
          </p>
        </div>
        {auditLog.length === 0 ? (
          <div className="p-6 text-xs text-[#667085]">
            No remediation or refresh audit events recorded yet in this session.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {auditLog.map((entry) => (
              <div
                key={entry.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="font-medium text-[#172033]">{entry.summary}</div>
                  <div className="text-[#667085]">
                    Actor: {entry.actor} ·{' '}
                    {entry.confirmedByUser ? 'Explicit User Confirmation' : 'Read Evaluation'}
                    {entry.isDemoData ? ' · Demo Simulation' : ''}
                  </div>
                </div>
                <span className="font-mono text-[#667085] tabular-nums">
                  {entry.timestamp.slice(0, 19).replace('T', ' ')} UTC
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
