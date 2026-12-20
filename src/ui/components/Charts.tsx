import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RISK_CATEGORY_WEIGHTS } from '../../shared/constants/scoring';
import type {
  AssessmentHistoryEntry,
  CategoryScoreBreakdown,
  ReleaseMetricsSummary,
} from '../../shared/types/release';

export function RiskCategoryChart({
  breakdown,
}: {
  breakdown: CategoryScoreBreakdown[];
}) {
  const data = breakdown.map((item) => ({
    name: RISK_CATEGORY_WEIGHTS[item.category].shortLabel,
    points: item.cappedPoints,
    maxPoints: item.maxPoints,
    remaining: Math.max(0, item.maxPoints - item.cappedPoints),
    available: item.dataAvailable,
    findings: item.findingCount,
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: '#475467', fontSize: 11 }}
            axisLine={{ stroke: '#E2E8F0' }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: '#475467', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            domain={[0, 25]}
          />
          <Tooltip
            cursor={{ fill: '#F8FAFC' }}
            contentStyle={{
              backgroundColor: '#101828',
              borderColor: '#1E293B',
              borderRadius: '6px',
              color: '#F8FAFC',
              fontSize: '12px',
            }}
            formatter={(value, name) => [
              `${value ?? 0} pts`,
              name === 'points' ? 'Risk Points' : 'Headroom to Cap',
            ]}
          />
          <Bar dataKey="points" radius={[4, 4, 0, 0]} maxBarSize={36}>
            {data.map((entry, idx) => (
              <Cell
                key={`cell-${idx}`}
                fill={
                  !entry.available
                    ? '#CBD5E1'
                    : entry.points >= entry.maxPoints * 0.65
                      ? '#DC2626'
                      : entry.points > 0
                        ? '#D97706'
                        : '#16A34A'
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function IssueAndDeliveryChart({
  metrics,
}: {
  metrics: ReleaseMetricsSummary;
}) {
  const data = [
    {
      name: 'Jira Resolved',
      count: metrics.resolvedIssues,
      color: '#16A34A',
    },
    {
      name: 'Open Bugs',
      count: metrics.openBugs,
      color: '#DC2626',
    },
    {
      name: 'Blocked Deps',
      count: metrics.blockedIssues,
      color: '#D97706',
    },
    {
      name: 'Open PRs',
      count: metrics.openPullRequests,
      color: '#6366F1',
    },
    {
      name: 'Failed Builds',
      count: metrics.failedPipelines,
      color: '#B91C1C',
    },
  ];

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 16, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fill: '#475467', fontSize: 11 }}
            axisLine={{ stroke: '#E2E8F0' }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={102}
            tick={{ fill: '#172033', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: '#F8FAFC' }}
            contentStyle={{
              backgroundColor: '#101828',
              borderColor: '#1E293B',
              borderRadius: '6px',
              color: '#F8FAFC',
              fontSize: '12px',
            }}
          />
          <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={22}>
            {data.map((entry, idx) => (
              <Cell key={`bar-${idx}`} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ReadinessTrendChart({
  history,
}: {
  history: AssessmentHistoryEntry[];
}) {
  const ordered = [...history]
    .sort((a, b) => Date.parse(a.generatedAt) - Date.parse(b.generatedAt))
    .map((entry) => ({
      timestamp: entry.generatedAt.slice(5, 16).replace('T', ' '),
      readiness: entry.readinessScore ?? 0,
      risk: entry.riskScore ?? 0,
      coverage: entry.integrationCoverage,
    }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={ordered} margin={{ top: 10, right: 20, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis
            dataKey="timestamp"
            tick={{ fill: '#475467', fontSize: 11 }}
            axisLine={{ stroke: '#E2E8F0' }}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fill: '#475467', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#101828',
              borderColor: '#1E293B',
              borderRadius: '6px',
              color: '#F8FAFC',
              fontSize: '12px',
            }}
          />
          <Legend wrapperStyle={{ fontSize: '12px' }} />
          <Line
            type="monotone"
            dataKey="readiness"
            name="Readiness Score"
            stroke="#16A34A"
            strokeWidth={2.5}
            dot={{ r: 4 }}
          />
          <Line
            type="monotone"
            dataKey="risk"
            name="Risk Score"
            stroke="#DC2626"
            strokeWidth={2}
            dot={{ r: 4 }}
          />
          <Line
            type="monotone"
            dataKey="coverage"
            name="Integration Coverage %"
            stroke="#6366F1"
            strokeDasharray="4 4"
            strokeWidth={1.75}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
