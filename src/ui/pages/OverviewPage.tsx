import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitPullRequest,
  Layers,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { RISK_CATEGORY_WEIGHTS } from '../../shared/constants/scoring';
import type {
  ReleaseAssessment,
  RemediationAction,
  RiskCategory,
  RiskFinding,
  RiskSeverity,
} from '../../shared/types/release';
import { IssueAndDeliveryChart, RiskCategoryChart } from '../components/Charts';
import {
  ConnectionStatusLabel,
  DecisionIndicator,
  SeverityIndicator,
} from '../components/StatusPrimitives';

export function OverviewPage({
  assessment,
  remediationPlan,
  onSelectFinding,
  onNavigateToFindings,
  onNavigateToFixPlanner,
  onNavigateToAnalyst,
}: {
  assessment: ReleaseAssessment;
  remediationPlan: RemediationAction[];
  onSelectFinding: (finding: RiskFinding) => void;
  onNavigateToFindings: (filter?: { severity?: RiskSeverity; category?: RiskCategory }) => void;
  onNavigateToFixPlanner: () => void;
  onNavigateToAnalyst: () => void;
}) {
  const criticalCount = assessment.risks.filter((r) => r.severity === 'critical').length;
  const highCount = assessment.risks.filter((r) => r.severity === 'high').length;
  const mediumCount = assessment.risks.filter((r) => r.severity === 'medium').length;
  const lowCount = assessment.risks.filter((r) => r.severity === 'low').length;

  const summaryCards: Array<{
    label: string;
    value: number;
    subtext: string;
    tone: string;
    onClick: () => void;
  }> = [
    {
      label: 'Critical Risks',
      value: criticalCount,
      subtext: 'Blocker-level impact',
      tone: criticalCount > 0 ? 'text-[#DC2626]' : 'text-[#172033]',
      onClick: () => onNavigateToFindings({ severity: 'critical' }),
    },
    {
      label: 'High Risks',
      value: highCount,
      subtext: 'Requires remediation',
      tone: highCount > 0 ? 'text-[#D97706]' : 'text-[#172033]',
      onClick: () => onNavigateToFindings({ severity: 'high' }),
    },
    {
      label: 'Medium Risks',
      value: mediumCount,
      subtext: 'Investigate before cut',
      tone: 'text-[#172033]',
      onClick: () => onNavigateToFindings({ severity: 'medium' }),
    },
    {
      label: 'Low Risks',
      value: lowCount,
      subtext: 'Minor hygiene gaps',
      tone: 'text-[#667085]',
      onClick: () => onNavigateToFindings({ severity: 'low' }),
    },
    {
      label: 'Open Blockers',
      value: assessment.metricsSummary.blockedIssues,
      subtext: 'Unresolved Jira links',
      tone: assessment.metricsSummary.blockedIssues > 0 ? 'text-[#DC2626]' : 'text-[#172033]',
      onClick: () => onNavigateToFindings({ category: 'blocked_dependencies' }),
    },
    {
      label: 'Risky Pull Requests',
      value: assessment.metricsSummary.openPullRequests,
      subtext: 'Open or stale merges',
      tone: assessment.metricsSummary.openPullRequests > 0 ? 'text-[#D97706]' : 'text-[#172033]',
      onClick: () => onNavigateToFindings({ category: 'risky_pull_requests' }),
    },
    {
      label: 'Failed Pipelines',
      value: assessment.metricsSummary.failedPipelines,
      subtext: 'CI build failures',
      tone: assessment.metricsSummary.failedPipelines > 0 ? 'text-[#DC2626]' : 'text-[#172033]',
      onClick: () => onNavigateToFindings({ category: 'failed_pipelines' }),
    },
    {
      label: 'Missing Reviews',
      value: assessment.metricsSummary.missingReviewPullRequests,
      subtext: 'Below approval policy',
      tone:
        assessment.metricsSummary.missingReviewPullRequests > 0
          ? 'text-[#D97706]'
          : 'text-[#172033]',
      onClick: () => onNavigateToFindings({ category: 'missing_reviews' }),
    },
  ];

  const readinessDisplay =
    assessment.readinessScore !== null ? assessment.readinessScore : '—';
  const riskDisplay = assessment.riskScore !== null ? assessment.riskScore : '—';
  const confidenceDisplay =
    assessment.assessmentConfidence !== null ? `${assessment.assessmentConfidence}%` : '—';

  const scoreAccent =
    assessment.decision === 'GO'
      ? 'text-[#16A34A]'
      : assessment.decision === 'INVESTIGATE'
        ? 'text-[#D97706]'
        : assessment.decision === 'HOLD'
          ? 'text-[#DC2626]'
          : 'text-slate-400';

  return (
    <div className="space-y-6">
      {/* Release Readiness Hero */}
      <section className="bg-[#101828] text-white rounded-lg border border-slate-800 p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-3 flex items-center gap-5 border-b lg:border-b-0 lg:border-r border-slate-800 pb-5 lg:pb-0 lg:pr-6">
            <div>
              <div className="text-xs font-medium text-slate-400">Readiness Score</div>
              <div className={`text-5xl font-bold font-mono tabular-nums mt-1 ${scoreAccent}`}>
                {readinessDisplay}
                <span className="text-lg font-normal text-slate-400">/100</span>
              </div>
              <div className="text-xs text-slate-400 font-mono tabular-nums mt-1.5">
                Risk Score: {riskDisplay}/100
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <DecisionIndicator decision={assessment.decision} size="lg" />
              {assessment.criticalBlockerOverride && (
                <span className="text-xs font-medium text-red-300">
                  Critical blocker override active
                </span>
              )}
            </div>
            <h2 className="text-xl font-semibold text-white tracking-tight">
              {assessment.versionName} Release Readiness
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              {assessment.decisionReason}
            </p>
            {assessment.missingData.length > 0 && (
              <div className="pt-1 text-xs text-amber-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{assessment.missingData[0]}</span>
              </div>
            )}
          </div>

          <div className="lg:col-span-3 grid grid-cols-2 gap-4 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-slate-800 lg:pl-6">
            <div>
              <div className="text-xs text-slate-400">Detected Risks</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-white mt-0.5">
                {assessment.risks.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Critical Blockers</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-red-400 mt-0.5">
                {criticalCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Confidence</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-white mt-0.5">
                {confidenceDisplay}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Coverage</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-indigo-300 mt-0.5">
                {assessment.integrationCoverage}%
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8 Interactive Risk Summary Cards */}
      <section aria-label="Risk summary metrics">
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
          {summaryCards.map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="text-left bg-white border border-slate-200 hover:border-[#6366F1]/60 rounded-lg p-3.5 transition-colors cursor-pointer"
            >
              <div className="text-xs font-medium text-[#667085] truncate">{card.label}</div>
              <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${card.tone}`}>
                {card.value}
              </div>
              <div className="text-[11px] text-[#667085] mt-1 truncate">{card.subtext}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Interactive Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#172033]">
                Risk Contribution by Category
              </h3>
              <p className="text-xs text-[#667085]">
                Deterministic points capped against configured category weights (Total max 100)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateToFindings()}
              className="text-xs font-medium text-[#4F46E5] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspect all findings
            </button>
          </div>
          <RiskCategoryChart breakdown={assessment.categoryBreakdown} />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#172033]">
              Release Delivery & Engineering Signals
            </h3>
            <p className="text-xs text-[#667085]">
              Normalized counts across Jira issues, Bitbucket PRs, and CI builds
            </p>
          </div>
          <IssueAndDeliveryChart metrics={assessment.metricsSummary} />
        </div>
      </section>

      {/* Release Health Overview Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#172033]">Release Health Overview</h3>
            <p className="text-xs text-[#667085]">
              Domain coverage, connection status, and freshness across connected Atlassian systems
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToAnalyst}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
          >
            <span>Ask AI Release Analyst</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-[#667085]">
                <th className="py-2.5 px-5">System / Domain</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Key Signal</th>
                <th className="py-2.5 px-4 text-right">Coverage</th>
                <th className="py-2.5 px-5 text-right">Freshness</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {assessment.integrationStatus
                .filter((i) => i.platform !== 'rovo')
                .map((integration) => {
                  const signalSummary =
                    integration.platform === 'jira'
                      ? `${assessment.metricsSummary.resolvedIssues}/${assessment.metricsSummary.totalIssues} resolved · ${assessment.metricsSummary.openBugs} open bugs · ${assessment.metricsSummary.blockedIssues} blocked`
                      : integration.platform === 'bitbucket'
                        ? `${assessment.metricsSummary.openPullRequests}/${assessment.metricsSummary.totalPullRequests} open PRs · ${assessment.metricsSummary.failedPipelines} failed builds · ${assessment.metricsSummary.missingReviewPullRequests} missing reviews`
                        : `${assessment.metricsSummary.confluenceDocsFound} release doc(s) found · ${assessment.metricsSummary.documentationIssues} gap(s)`;

                  return (
                    <tr key={integration.platform} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 font-medium text-[#172033]">
                        {integration.label}
                      </td>
                      <td className="py-3 px-4">
                        <ConnectionStatusLabel status={integration.connectionStatus} />
                      </td>
                      <td className="py-3 px-4 text-xs text-[#475467]">{signalSummary}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#172033]">
                        {integration.dataCoverage}%
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs tabular-nums text-[#667085]">
                        {integration.freshnessMinutes !== null
                          ? `${integration.freshnessMinutes}m ago`
                          : 'N/A'}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Findings + Recommended Actions */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#172033]">
                Priority Risk Findings
              </h3>
              <p className="text-xs text-[#667085]">
                Click any finding to inspect supporting evidence and provenance
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateToFindings()}
              className="text-xs font-medium text-[#4F46E5] hover:underline cursor-pointer"
            >
              View all ({assessment.risks.length})
            </button>
          </div>
          {assessment.risks.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#667085]">
              <CheckCircle2 className="w-8 h-8 text-[#16A34A] mx-auto mb-2" />
              No active risk findings detected for {assessment.versionName}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {assessment.risks.slice(0, 5).map((finding) => (
                <button
                  key={finding.id}
                  type="button"
                  onClick={() => onSelectFinding(finding)}
                  className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-start justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#667085]">
                      <SeverityIndicator severity={finding.severity} />
                      <span className="font-mono font-semibold text-[#172033]">
                        {finding.sourceId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{finding.sourcePlatform}</span>
                      <span aria-hidden="true">·</span>
                      <span>{RISK_CATEGORY_WEIGHTS[finding.category].shortLabel}</span>
                    </div>
                    <div className="text-sm font-medium text-[#172033] truncate">
                      {finding.title}
                    </div>
                    <div className="text-xs text-[#667085] line-clamp-1">
                      {finding.explanation}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-semibold text-[#172033] tabular-nums">
                      -{finding.contribution} pts
                    </div>
                    <div className="text-[11px] text-[#667085] mt-0.5 capitalize">
                      {finding.evidenceType}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#172033]">Recommended Actions</h3>
              <p className="text-xs text-[#667085]">
                Ranked by blocker impact and readiness recovery
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateToFixPlanner}
              className="text-xs font-medium text-[#4F46E5] hover:underline cursor-pointer"
            >
              Open Fix Planner
            </button>
          </div>

          {remediationPlan.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#667085]">
              All release readiness checks are nominal.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {remediationPlan.slice(0, 5).map((action) => (
                <div key={action.id} className="px-5 py-3.5 flex items-start gap-3">
                  <div className="w-6 h-6 rounded bg-[#101828] text-white text-xs font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    {action.rank}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-sm font-medium text-[#172033]">{action.title}</div>
                    <div className="text-xs text-[#667085]">
                      {action.expectedBenefit} · Owner: {action.suggestedOwner}
                    </div>
                  </div>
                  <span className="text-xs font-mono text-[#667085] shrink-0">
                    {action.suggestedPriority}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
