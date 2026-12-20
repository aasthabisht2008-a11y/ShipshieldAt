import { AlertTriangle, Lock, Server } from 'lucide-react';
import type { ReleaseAssessment } from '../../shared/types/release';
import { ConnectionStatusLabel } from '../components/StatusPrimitives';

const FORGE_SCOPES = [
  {
    scope: 'read:jira-work',
    purpose: 'Read Jira projects, release versions, issues, priorities, statuses, and issue links.',
  },
  {
    scope: 'write:jira-work',
    purpose: 'Create user-confirmed Jira remediation tasks and link them to source issues.',
  },
  {
    scope: 'read:jira-user',
    purpose: 'Resolve assignee display metadata for remediation owner recommendations.',
  },
  {
    scope: 'read:confluence-content.summary',
    purpose: 'Read release notes, test plans, known issues, and deployment checklists.',
  },
  {
    scope: 'read:confluence-space.summary',
    purpose: 'Identify Confluence space context for release documentation matches.',
  },
  {
    scope: 'search:confluence',
    purpose: 'Run conservative CQL queries matching project and release identifiers.',
  },
  {
    scope: 'storage:app',
    purpose: 'Persist assessment history, project settings, and remediation audit logs in Forge KVS.',
  },
];

export function IntegrationsPage({
  assessment,
  liveStatusNote,
}: {
  assessment: ReleaseAssessment;
  liveStatusNote: string;
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#172033]">
          <Server className="w-4 h-4 text-[#6366F1]" aria-hidden="true" />
          <span>Runtime Connectivity Status</span>
        </div>
        <p className="text-sm text-[#475467]">{liveStatusNote}</p>
      </div>

      {/* Honest Integration Matrix */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {assessment.integrationStatus.map((item) => (
          <div
            key={item.platform}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[#172033]">{item.label}</h3>
                <div className="text-xs text-[#667085] mt-0.5 font-mono">
                  {item.sourceMechanism}
                </div>
              </div>
              <ConnectionStatusLabel status={item.connectionStatus} />
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
              <div>
                <div className="text-[#667085]">Permission</div>
                <div className="font-medium text-[#172033] capitalize mt-0.5">
                  {item.permissionStatus.replace('_', ' ')}
                </div>
              </div>
              <div>
                <div className="text-[#667085]">Coverage</div>
                <div className="font-mono font-semibold text-[#172033] tabular-nums mt-0.5">
                  {item.dataCoverage}%
                </div>
              </div>
              <div>
                <div className="text-[#667085]">Freshness</div>
                <div className="font-mono text-[#172033] tabular-nums mt-0.5">
                  {item.freshnessMinutes !== null ? `${item.freshnessMinutes}m` : 'N/A'}
                </div>
              </div>
            </div>

            {item.lastError && (
              <div className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded px-3 py-2">
                {item.lastError}
              </div>
            )}

            {item.limitationNote && (
              <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                <span>{item.limitationNote}</span>
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Least-Privilege Forge Scopes */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#6366F1]" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-[#172033]">
              Declared Forge Scopes (Least Privilege)
            </h3>
            <p className="text-xs text-[#667085]">
              Every permission scope in manifest.yml is documented and justified below
            </p>
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {FORGE_SCOPES.map((s) => (
            <div
              key={s.scope}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <code className="font-mono font-semibold text-[#172033]">{s.scope}</code>
              <span className="text-[#475467]">{s.purpose}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
