import { Calendar, Play, RefreshCw } from 'lucide-react';
import type {
  ProjectSummary,
  ReleaseAssessment,
  ReleaseVersion,
} from '../../shared/types/release';
import { DecisionIndicator } from '../components/StatusPrimitives';

export function ReleasesPage({
  projects,
  selectedProjectKey,
  versions,
  selectedVersionId,
  currentAssessment,
  loading,
  onSelectProject,
  onSelectVersion,
  onRunAssessment,
}: {
  projects: ProjectSummary[];
  selectedProjectKey: string;
  versions: ReleaseVersion[];
  selectedVersionId: string;
  currentAssessment: ReleaseAssessment | null;
  loading: boolean;
  onSelectProject: (key: string) => void;
  onSelectVersion: (version: ReleaseVersion) => void;
  onRunAssessment: (version: ReleaseVersion, forceRefresh: boolean) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label
              htmlFor="releases-project-select"
              className="block text-xs font-medium text-[#667085] mb-1"
            >
              Jira Project
            </label>
            <select
              id="releases-project-select"
              value={selectedProjectKey}
              onChange={(e) => onSelectProject(e.target.value)}
              className="px-3 py-2 rounded-md border border-slate-300 text-sm text-[#172033] bg-white min-w-[220px]"
            >
              {projects.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="text-xs text-[#667085] pb-2">
            Showing {versions.length} non-archived release version(s)
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-[#172033]">Project Release Versions</h2>
          <p className="text-xs text-[#667085]">
            Select any release to evaluate deterministic readiness across Jira, Bitbucket DevInfo, and Confluence
          </p>
        </div>

        {versions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#667085]">
            No release versions found in project {selectedProjectKey}. Create a version in Jira Releases to assess it with ShipShield.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {versions.map((version) => {
              const isSelected = version.id === selectedVersionId;
              const isCurrent =
                isSelected && currentAssessment?.versionId === version.id;

              return (
                <div
                  key={version.id}
                  className={`px-5 py-4 flex flex-wrap items-center justify-between gap-4 ${
                    isSelected ? 'bg-indigo-50/40' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-sm font-semibold text-[#172033]">
                        {version.name}
                      </span>
                      <span className="text-xs text-[#667085] font-mono">
                        ID {version.id}
                      </span>
                      <span className="text-xs text-[#667085]">·</span>
                      <span className="text-xs font-medium text-[#475467]">
                        {version.released ? 'Released' : 'Unreleased'}
                      </span>
                      {version.releaseDate && (
                        <>
                          <span className="text-xs text-[#667085]">·</span>
                          <span className="inline-flex items-center gap-1 text-xs text-[#667085] font-mono">
                            <Calendar className="w-3 h-3" aria-hidden="true" />
                            {version.releaseDate}
                          </span>
                        </>
                      )}
                    </div>
                    {version.description && (
                      <p className="text-xs text-[#667085]">{version.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    {isCurrent && currentAssessment ? (
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-mono font-semibold text-[#172033] tabular-nums">
                          {currentAssessment.readinessScore ?? 'N/A'}/100
                        </span>
                        <DecisionIndicator decision={currentAssessment.decision} size="sm" />
                      </div>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => onSelectVersion(version)}
                      className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-[#172033] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isSelected ? 'Open Radar' : 'Select'}
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => onRunAssessment(version, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {loading && isSelected ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Run Assessment</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
