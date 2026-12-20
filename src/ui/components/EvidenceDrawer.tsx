import { ExternalLink, ShieldCheck, Wrench, X } from 'lucide-react';
import { RISK_CATEGORY_WEIGHTS } from '../../shared/constants/scoring';
import type { RiskFinding } from '../../shared/types/release';
import { SeverityIndicator } from './StatusPrimitives';

export function EvidenceDrawer({
  finding,
  onClose,
  onPlanRemediation,
}: {
  finding: RiskFinding | null;
  onClose: () => void;
  onPlanRemediation: (finding: RiskFinding) => void;
}) {
  if (!finding) return null;

  const categoryMeta = RISK_CATEGORY_WEIGHTS[finding.category];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#101828]/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-drawer-title"
    >
      <div className="w-full max-w-xl bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#667085]">
              <span className="font-mono font-semibold text-[#172033]">
                {finding.sourceId}
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{finding.sourcePlatform}</span>
              <span aria-hidden="true">·</span>
              <span>{categoryMeta.label}</span>
            </div>
            <h2
              id="evidence-drawer-title"
              className="text-lg font-semibold text-[#172033] leading-snug"
            >
              {finding.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence drawer"
            className="p-2 rounded-md text-[#667085] hover:text-[#172033] hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <div className="grid grid-cols-3 gap-4 pb-5 border-b border-slate-200">
            <div>
              <div className="text-xs text-[#667085] mb-1">Severity</div>
              <SeverityIndicator severity={finding.severity} />
            </div>
            <div>
              <div className="text-xs text-[#667085] mb-1">Score Impact</div>
              <div className="text-sm font-mono font-semibold text-[#172033] tabular-nums">
                -{finding.contribution} pts
              </div>
            </div>
            <div>
              <div className="text-xs text-[#667085] mb-1">Confidence</div>
              <div className="text-sm font-mono font-semibold text-[#172033] tabular-nums">
                {finding.confidence}%
              </div>
            </div>
          </div>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#172033]">Evidence Provenance</h3>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#172033]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#6366F1]" aria-hidden="true" />
                {finding.evidenceType === 'verified'
                  ? 'Verified Atlassian Record'
                  : 'Inferred Gap (Conservative Check)'}
              </span>
            </div>
            <p className="text-sm text-[#475467] leading-relaxed">{finding.explanation}</p>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[#172033]">Detection Details</h3>
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-md bg-slate-50/70">
              {finding.evidenceDetails.map((detail, index) => (
                <li
                  key={index}
                  className="px-3.5 py-2.5 text-xs font-mono text-[#172033] leading-relaxed"
                >
                  {detail}
                </li>
              ))}
            </ul>
            <div className="text-xs text-[#667085]">
              Detected at{' '}
              <span className="font-mono">
                {finding.detectedAt.slice(0, 19).replace('T', ' ')} UTC
              </span>
              {finding.ownerHint ? ` · Suggested owner: ${finding.ownerHint}` : ''}
            </div>
          </section>

          <section className="space-y-2 pt-2 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-[#172033]">Recommended Remediation</h3>
            <p className="text-sm text-[#172033] leading-relaxed">{finding.recommendation}</p>
          </section>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          {finding.sourceUrl ? (
            <a
              href={finding.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F46E5] hover:underline"
            >
              <span>Open Source Record</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          ) : (
            <span className="text-xs text-[#667085]">
              Source ID: <span className="font-mono">{finding.sourceId}</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => onPlanRemediation(finding)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Preview Jira Remediation Task</span>
          </button>
        </div>
      </div>
    </div>
  );
}
