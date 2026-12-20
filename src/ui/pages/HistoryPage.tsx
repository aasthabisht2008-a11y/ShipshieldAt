import type { AssessmentHistoryEntry, ReleaseAssessment } from '../../shared/types/release';
import { ReadinessTrendChart } from '../components/Charts';
import { DecisionIndicator } from '../components/StatusPrimitives';

export function HistoryPage({
  assessment,
  history,
}: {
  assessment: ReleaseAssessment;
  history: AssessmentHistoryEntry[];
}) {
  const combinedHistory: AssessmentHistoryEntry[] =
    history.some((h) => h.id === assessment.id)
      ? history
      : [
          {
            id: assessment.id,
            projectKey: assessment.projectKey,
            versionId: assessment.versionId,
            versionName: assessment.versionName,
            readinessScore: assessment.readinessScore,
            riskScore: assessment.riskScore,
            decision: assessment.decision,
            assessmentConfidence: assessment.assessmentConfidence,
            integrationCoverage: assessment.integrationCoverage,
            riskCount: assessment.risks.length,
            criticalCount: assessment.risks.filter((r) => r.severity === 'critical').length,
            highCount: assessment.risks.filter((r) => r.severity === 'high').length,
            generatedAt: assessment.generatedAt,
            isDemoData: assessment.isDemoData,
            topFindingIds: assessment.risks.slice(0, 3).map((r) => r.id),
          },
          ...history,
        ];

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-[#172033]">
            Readiness & Risk Trend — {assessment.versionName}
          </h2>
          <p className="text-xs text-[#667085]">
            Historical snapshots tracked across assessments in Forge KVS (or browser storage in Demo Mode)
          </p>
        </div>
        {combinedHistory.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#667085]">
            Run an assessment to start recording release readiness trends.
          </div>
        ) : (
          <ReadinessTrendChart history={combinedHistory} />
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-[#172033]">
            Assessment Snapshots ({combinedHistory.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-[#667085]">
                <th className="py-2.5 px-5">Timestamp</th>
                <th className="py-2.5 px-4">Decision</th>
                <th className="py-2.5 px-4 text-right">Readiness</th>
                <th className="py-2.5 px-4 text-right">Risk</th>
                <th className="py-2.5 px-4 text-right">Confidence</th>
                <th className="py-2.5 px-4 text-right">Coverage</th>
                <th className="py-2.5 px-5 text-right">Findings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {combinedHistory.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5 font-mono text-[#172033] tabular-nums">
                    {item.generatedAt.slice(0, 19).replace('T', ' ')} UTC
                    {item.isDemoData ? ' (Demo)' : ''}
                  </td>
                  <td className="py-3 px-4">
                    <DecisionIndicator decision={item.decision} size="sm" />
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#172033]">
                    {item.readinessScore ?? 'N/A'}/100
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#475467]">
                    {item.riskScore ?? 'N/A'}/100
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#475467]">
                    {item.assessmentConfidence ?? 'N/A'}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#475467]">
                    {item.integrationCoverage}%
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-[#172033]">
                    {item.riskCount} ({item.criticalCount} crit)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
