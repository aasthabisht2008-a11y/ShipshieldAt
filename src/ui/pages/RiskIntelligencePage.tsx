import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { RISK_CATEGORY_WEIGHTS } from '../../shared/constants/scoring';
import type {
  ReleaseAssessment,
  RiskCategory,
  RiskFinding,
  RiskSeverity,
  SourcePlatform,
} from '../../shared/types/release';
import { SeverityIndicator } from '../components/StatusPrimitives';

export function RiskIntelligencePage({
  assessment,
  initialSeverity = 'all',
  initialCategory = 'all',
  onSelectFinding,
}: {
  assessment: ReleaseAssessment;
  initialSeverity?: RiskSeverity | 'all';
  initialCategory?: RiskCategory | 'all';
  onSelectFinding: (finding: RiskFinding) => void;
}) {
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<RiskSeverity | 'all'>(initialSeverity);
  const [categoryFilter, setCategoryFilter] = useState<RiskCategory | 'all'>(initialCategory);
  const [platformFilter, setPlatformFilter] = useState<SourcePlatform | 'all'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assessment.risks.filter((f) => {
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (platformFilter !== 'all' && f.sourcePlatform !== platformFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.sourceId.toLowerCase().includes(q) ||
        f.explanation.toLowerCase().includes(q)
      );
    });
  }, [assessment.risks, search, severityFilter, categoryFilter, platformFilter]);

  return (
    <div className="space-y-6">
      {/* Category Cap Breakdown */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-[#172033]">
            Deterministic Scoring Breakdown
          </h2>
          <p className="text-xs text-[#667085]">
            Each risk category is strictly capped to prevent score inflation from noisy duplicates
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-[#667085]">
                <th className="py-2.5 px-5">Risk Category</th>
                <th className="py-2.5 px-4">Evidence Status</th>
                <th className="py-2.5 px-4 text-right">Findings</th>
                <th className="py-2.5 px-4 text-right">Raw Points</th>
                <th className="py-2.5 px-4 text-right">Capped Score</th>
                <th className="py-2.5 px-5 text-right">Max Weight</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {assessment.categoryBreakdown.map((cat) => (
                <tr key={cat.category} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-5 font-medium text-[#172033]">{cat.label}</td>
                  <td className="py-2.5 px-4">
                    {cat.dataAvailable ? (
                      <span className="text-[#16A34A] font-medium">Verified Source</span>
                    ) : (
                      <span className="text-[#D97706] font-medium">
                        Unavailable (Unverified)
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#172033]">
                    {cat.findingCount}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#667085]">
                    {cat.rawPoints}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-[#172033]">
                    {cat.cappedPoints}
                  </td>
                  <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#667085]">
                    {cat.maxPoints}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Filter Toolbar & Findings Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search
              className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search issue key, PR, pipeline, or finding..."
              className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 text-xs text-[#172033]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as RiskSeverity | 'all')}
              className="px-2.5 py-1.5 rounded-md border border-slate-300 text-xs text-[#172033] bg-white"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as RiskCategory | 'all')}
              className="px-2.5 py-1.5 rounded-md border border-slate-300 text-xs text-[#172033] bg-white"
            >
              <option value="all">All Categories</option>
              {Object.values(RISK_CATEGORY_WEIGHTS).map((c) => (
                <option key={c.category} value={c.category}>
                  {c.shortLabel}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by platform"
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value as SourcePlatform | 'all')}
              className="px-2.5 py-1.5 rounded-md border border-slate-300 text-xs text-[#172033] bg-white"
            >
              <option value="all">All Platforms</option>
              <option value="jira">Jira</option>
              <option value="bitbucket">Bitbucket</option>
              <option value="confluence">Confluence</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#667085]">
            No risk findings match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-[#667085]">
                  <th className="py-2.5 px-5">Severity</th>
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-4">Finding & Evidence Summary</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4 text-right">Conf.</th>
                  <th className="py-2.5 px-5 text-right">Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((finding) => (
                  <tr
                    key={finding.id}
                    onClick={() => onSelectFinding(finding)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-5 whitespace-nowrap">
                      <SeverityIndicator severity={finding.severity} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[#172033]">
                        {finding.sourceId}
                      </div>
                      <div className="text-[11px] text-[#667085] capitalize">
                        {finding.sourcePlatform}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <div className="font-medium text-sm text-[#172033]">
                        {finding.title}
                      </div>
                      <div className="text-xs text-[#667085] line-clamp-2 mt-0.5">
                        {finding.explanation}
                      </div>
                    </td>
                    <td className="py-3 px-4 capitalize text-[#475467] whitespace-nowrap">
                      {finding.evidenceType}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#172033]">
                      {finding.confidence}%
                    </td>
                    <td className="py-3 px-5 text-right font-mono font-semibold tabular-nums text-[#172033]">
                      -{finding.contribution}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
