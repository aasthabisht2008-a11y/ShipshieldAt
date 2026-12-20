import { useState } from 'react';
import { Bot, Send, ShieldCheck } from 'lucide-react';
import type {
  AnalystQueryResponse,
  AssessmentHistoryEntry,
  DataMode,
  ReleaseAssessment,
  RiskFinding,
} from '../../shared/types/release';
import { shipShieldClient } from '../services/forgeBridgeClient';
import { DecisionIndicator, SeverityIndicator } from '../components/StatusPrimitives';

const PRESET_QUESTIONS = [
  'Can we ship this release?',
  'What are the critical blockers?',
  'Which bugs should we fix first?',
  'Which pull requests need attention?',
  'Are all important dependencies resolved?',
  'What happens if we ship now?',
  'What changed since the previous assessment?',
];

export function AiAnalystPage({
  assessment,
  previousAssessment,
  dataMode,
  onSelectFindingById,
}: {
  assessment: ReleaseAssessment;
  previousAssessment: AssessmentHistoryEntry | null;
  dataMode: DataMode;
  onSelectFindingById: (finding: RiskFinding) => void;
}) {
  const [question, setQuestion] = useState('Can we ship this release?');
  const [loading, setLoading] = useState(false);
  const [responses, setResponses] = useState<AnalystQueryResponse[]>(() => []);

  const handleAsk = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const res = await shipShieldClient.askReleaseAnalyst(
        {
          question: trimmed,
          assessment,
          previousAssessment,
        },
        dataMode
      );
      setResponses((prev) => [res, ...prev]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <div className="xl:col-span-8 space-y-6">
        {/* Query Composer */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#172033]">
              Ask ShipShield Release Analyst
            </h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Grounded strictly in verified findings and deterministic scoring for{' '}
              <span className="font-mono font-medium text-[#172033]">
                {assessment.versionName}
              </span>
              . Does not hallucinate issue keys or override score rules.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk(question);
            }}
            className="flex gap-2.5"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about release readiness, blockers, PRs, pipelines, or docs..."
              className="flex-1 px-3.5 py-2.5 rounded-md border border-slate-300 text-sm text-[#172033]"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loading ? 'Analyzing...' : 'Investigate'}</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {PRESET_QUESTIONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setQuestion(preset);
                  void handleAsk(preset);
                }}
                className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs text-[#172033] transition-colors cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </section>

        {/* Structured Responses */}
        {responses.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
            <Bot className="w-8 h-8 text-[#6366F1] mx-auto" aria-hidden="true" />
            <div className="text-sm font-medium text-[#172033]">
              Ready to investigate {assessment.versionName}
            </div>
            <p className="text-xs text-[#667085] max-w-md mx-auto">
              Select a suggested prompt above or ask your own question to generate a 6-part evidence-backed briefing.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {responses.map((res) => (
              <article
                key={res.id}
                className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <div className="text-xs text-[#667085]">Question</div>
                    <h3 className="text-sm font-semibold text-[#172033]">{res.question}</h3>
                  </div>
                  <DecisionIndicator decision={res.releaseDecision.decision} size="sm" />
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[#475467]">
                    1. Executive Summary
                  </div>
                  <p className="text-sm text-[#172033] leading-relaxed">
                    {res.executiveSummary}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#475467]">2. Release Decision</div>
                  <div className="text-xs font-mono text-[#172033] bg-slate-50 border border-slate-200 rounded px-3 py-2">
                    Decision: {res.releaseDecision.decision} · Readiness:{' '}
                    {res.releaseDecision.readinessScore ?? 'N/A'}/100 · Risk:{' '}
                    {res.releaseDecision.riskScore ?? 'N/A'}/100 · Blocker Override:{' '}
                    {res.releaseDecision.criticalBlockerOverride ? 'YES' : 'NO'}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#475467]">3. Main Risks</div>
                  <ul className="space-y-1.5 text-xs text-[#475467]">
                    {res.mainRisks.map((risk, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {risk}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#475467]">
                    4. Supporting Evidence ({res.supportingEvidence.length})
                  </div>
                  {res.supportingEvidence.length === 0 ? (
                    <div className="text-xs text-[#667085]">No citations applicable.</div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                      {res.supportingEvidence.map((cite) => (
                        <button
                          key={cite.findingId}
                          type="button"
                          onClick={() => {
                            const match = assessment.risks.find(
                              (r) => r.id === cite.findingId
                            );
                            if (match) onSelectFindingById(match);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <SeverityIndicator severity={cite.severity} />
                            <span className="font-mono text-xs font-semibold text-[#172033]">
                              {cite.sourceId}
                            </span>
                            <span className="text-xs text-[#475467] truncate">
                              {cite.title}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#4F46E5] shrink-0">
                            Inspect evidence
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#475467]">
                    5. Recommended Actions
                  </div>
                  <ul className="space-y-1 text-xs text-[#172033]">
                    {res.recommendedActions.map((act, idx) => (
                      <li key={idx}>{act}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 border-t border-slate-100 text-xs text-[#667085]">
                  <strong className="text-[#475467]">
                    6. Confidence & Missing Information:
                  </strong>{' '}
                  {res.confidenceAndMissingInfo}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Rovo Release Guardian & MCP Reference Sidebar */}
      <aside className="xl:col-span-4 space-y-4">
        <div className="bg-[#101828] text-white border border-slate-800 rounded-lg p-5 space-y-3">
          <div className="flex items-center gap-2 text-indigo-300 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Atlassian Rovo Agent</span>
          </div>
          <h3 className="text-base font-semibold">ShipShield Release Guardian</h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Configured in <code className="text-indigo-300">manifest.yml</code> under{' '}
            <code className="text-indigo-300">rovo:agent</code> and{' '}
            <code className="text-indigo-300">rovo:mcp</code> so Jira and Rovo Studio users can invoke ShipShield intelligence tools directly.
          </p>
          <div className="pt-2 border-t border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-400">
              Registered Actions & MCP Tools
            </div>
            <ul className="space-y-1.5 text-xs font-mono text-slate-200">
              <li>GET · get-release-health</li>
              <li>GET · get-release-risks</li>
              <li>GET · investigate-risk</li>
              <li>GET · generate-fix-plan</li>
              <li>GET · get-release-evidence</li>
              <li className="text-amber-300">POST · create-remediation-task (confirm gated)</li>
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}
