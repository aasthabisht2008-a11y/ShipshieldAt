import { useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { DECISION_THRESHOLDS, RISK_CATEGORY_WEIGHTS } from '../../shared/constants/scoring';
import type { DataMode, ShipShieldSettings } from '../../shared/types/release';
import { ErrorBoundary } from '../components/ErrorBoundary';
import {
  BitbucketConnectionCard,
  type BitbucketConnectionController,
} from '../components/BitbucketConnectionCard';

export function SettingsPage({
  settings,
  liveAvailable,
  bitbucket,
  onSave,
}: {
  settings: ShipShieldSettings;
  liveAvailable: boolean;
  bitbucket: BitbucketConnectionController;
  onSave: (next: Partial<ShipShieldSettings>) => Promise<void>;
}) {
  const [draft, setDraft] = useState<ShipShieldSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      await onSave(draft);
      setSavedBanner(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5"
      >
        <div>
          <h2 className="text-sm font-semibold text-[#172033]">
            Workspace & Assessment Settings
          </h2>
          <p className="text-xs text-[#667085]">
            Configure data mode, integration retrieval, and human-confirmation guardrails
          </p>
        </div>

        {savedBanner && (
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
            <span>Settings saved.</span>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label
              htmlFor="settings-data-mode"
              className="block text-xs font-medium text-[#475467] mb-1"
            >
              Data Source Mode
            </label>
            <select
              id="settings-data-mode"
              value={draft.dataMode}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, dataMode: e.target.value as DataMode }))
              }
              className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm text-[#172033] bg-white"
            >
              <option value="demo">Demo Mode (NOVA 2.5.0 fixtures — clearly labeled)</option>
              <option value="live" disabled={!liveAvailable}>
                Live Atlassian Forge Mode {liveAvailable ? '(Connected)' : '(Requires Forge site deployment)'}
              </option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="settings-pr-approvals"
                className="block text-xs font-medium text-[#475467] mb-1"
              >
                Required PR Approvals
              </label>
              <input
                id="settings-pr-approvals"
                type="number"
                min={1}
                max={5}
                value={draft.requiredPrApprovals}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    requiredPrApprovals: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm font-mono text-[#172033]"
              />
            </div>

            <div>
              <label
                htmlFor="settings-doc-stale"
                className="block text-xs font-medium text-[#475467] mb-1"
              >
                Confluence Doc Freshness Threshold (days)
              </label>
              <input
                id="settings-doc-stale"
                type="number"
                min={1}
                max={90}
                value={draft.staleDocThresholdDays}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    staleDocThresholdDays: Math.max(1, Number(e.target.value) || 14),
                  }))
                }
                className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm font-mono text-[#172033]"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2.5 text-xs text-[#172033] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enableBitbucketDevInfo}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    enableBitbucketDevInfo: e.target.checked,
                  }))
                }
                className="rounded border-slate-300"
              />
              <span>Include Bitbucket PR/build availability in assessments</span>
            </label>
            <p className="pl-6 text-xs text-[#667085]">
              Pull request and pipeline data comes from the Bitbucket connection below (optional).
            </p>

            <label className="flex items-center gap-2.5 text-xs text-[#172033] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enableConfluenceChecks}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    enableConfluenceChecks: e.target.checked,
                  }))
                }
                className="rounded border-slate-300"
              />
              <span>Verify Confluence release documentation completeness</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-[#172033]">
              <input
                type="checkbox"
                checked={true}
                disabled
                className="rounded border-slate-300 opacity-70"
              />
              <span>
                Enforce explicit human confirmation before creating Jira remediation tasks (Required by safety policy)
              </span>
            </label>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] text-white text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      <div className="xl:col-span-7">
        <ErrorBoundary label="The Bitbucket connection panel">
          <BitbucketConnectionCard {...bitbucket} />
        </ErrorBoundary>
      </div>

      <aside className="xl:col-span-5 xl:row-span-2 xl:col-start-8 xl:row-start-1 bg-white border border-slate-200 rounded-lg p-6 space-y-4 self-start">
        <div>
          <h3 className="text-sm font-semibold text-[#172033]">
            Deterministic Scoring Weights
          </h3>
          <p className="text-xs text-[#667085]">
            GO ≥ {DECISION_THRESHOLDS.GO_MIN} · INVESTIGATE {DECISION_THRESHOLDS.INVESTIGATE_MIN}–79 · HOLD &lt; {DECISION_THRESHOLDS.INVESTIGATE_MIN} (or any critical blocker)
          </p>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {Object.values(RISK_CATEGORY_WEIGHTS).map((w) => (
            <div key={w.category} className="py-2.5 flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-[#172033]">{w.label}</div>
                <div className="text-[#667085] mt-0.5">{w.description}</div>
              </div>
              <span className="font-mono font-semibold text-[#172033] shrink-0">
                {w.maxPoints} pts
              </span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
