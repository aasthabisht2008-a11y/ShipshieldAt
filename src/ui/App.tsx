import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  History,
  LayoutDashboard,
  Link2,
  Menu,
  PackageCheck,
  RefreshCw,
  Settings,
  Shield,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { DEFAULT_SETTINGS } from '../shared/constants/scoring';
import type {
  AssessmentHistoryEntry,
  AuditLogEntry,
  BitbucketConnectionSettings,
  DataMode,
  ProjectSummary,
  ProposedJiraIssue,
  ReleaseAssessment,
  ReleaseVersion,
  RemediationAction,
  RiskCategory,
  RiskFinding,
  RiskSeverity,
  ShipShieldSettings,
} from '../shared/types/release';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import { RemediationConfirmModal } from './components/RemediationConfirmModal';
import {
  DemoDataNotice,
  LoadingSkeletonPanel,
} from './components/StatusPrimitives';
import { AiAnalystPage } from './pages/AiAnalystPage';
import { FixPlannerPage } from './pages/FixPlannerPage';
import { HistoryPage } from './pages/HistoryPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReleasesPage } from './pages/ReleasesPage';
import { RiskIntelligencePage } from './pages/RiskIntelligencePage';
import { SettingsPage } from './pages/SettingsPage';
import { shipShieldClient } from './services/forgeBridgeClient';

type NavTab =
  | 'overview'
  | 'releases'
  | 'risks'
  | 'analyst'
  | 'fix-planner'
  | 'integrations'
  | 'history'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavTab; label: string; Icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'releases', label: 'Releases', Icon: PackageCheck },
  { id: 'risks', label: 'Risk Intelligence', Icon: ShieldAlert },
  { id: 'analyst', label: 'AI Analyst', Icon: Bot },
  { id: 'fix-planner', label: 'Fix Planner', Icon: Wrench },
  { id: 'integrations', label: 'Integrations', Icon: Link2 },
  { id: 'history', label: 'Assessment History', Icon: History },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export default function ShipShieldApp() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [initializing, setInitializing] = useState(true);
  const [loadingAssessment, setLoadingAssessment] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [dataMode, setDataMode] = useState<DataMode>('demo');
  const [liveAvailable, setLiveAvailable] = useState(false);
  const [liveStatusNote, setLiveStatusNote] = useState('');
  const [settings, setSettings] = useState<ShipShieldSettings>(DEFAULT_SETTINGS);
  const [bitbucketConnection, setBitbucketConnection] =
    useState<BitbucketConnectionSettings | null>(null);

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectKey, setSelectedProjectKey] = useState('NOVA');
  const [versions, setVersions] = useState<ReleaseVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState('25000');

  const [assessment, setAssessment] = useState<ReleaseAssessment | null>(null);
  const [history, setHistory] = useState<AssessmentHistoryEntry[]>([]);
  const [remediationPlan, setRemediationPlan] = useState<RemediationAction[]>([]);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);

  const [selectedFinding, setSelectedFinding] = useState<RiskFinding | null>(null);
  const [riskFilterPreset, setRiskFilterPreset] = useState<{
    severity?: RiskSeverity;
    category?: RiskCategory;
  }>({});

  const [pendingConfirmAction, setPendingConfirmAction] =
    useState<RemediationAction | null>(null);
  const [submittingRemediation, setSubmittingRemediation] = useState(false);
  const [remediationFeedback, setRemediationFeedback] = useState<string | null>(null);

  const loadReleaseData = useCallback(
    async (
      projectKey: string,
      versionId: string,
      versionName: string,
      mode: DataMode,
      forceRefresh = false
    ) => {
      setLoadingAssessment(true);
      setErrorMessage(null);
      try {
        const nextAssessment = await shipShieldClient.assessRelease(
          projectKey,
          versionId,
          versionName,
          mode,
          forceRefresh
        );
        const [nextHistory, nextPlan, nextAudit] = await Promise.all([
          shipShieldClient.getAssessmentHistory(projectKey, nextAssessment.versionId, mode),
          shipShieldClient.generateFixPlan(nextAssessment, mode),
          shipShieldClient.getAuditLog(projectKey, mode),
        ]);
        setAssessment(nextAssessment);
        setHistory(nextHistory);
        setRemediationPlan(nextPlan);
        setAuditLog(nextAudit);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to evaluate release readiness.'
        );
      } finally {
        setLoadingAssessment(false);
      }
    },
    []
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const ctx = await shipShieldClient.initialize();
        if (!mounted) return;
        setDataMode(ctx.dataMode);
        setLiveAvailable(ctx.liveAvailable);
        setLiveStatusNote(ctx.liveStatusNote);
        setSettings(ctx.settings);
        if (ctx.inForgeIframe && ctx.liveAvailable) {
          shipShieldClient
            .getBitbucketConnection()
            .then((c) => mounted && setBitbucketConnection(c))
            .catch(() => undefined);
        }
        setProjects(ctx.projects);
        setSelectedProjectKey(ctx.projectKey);

        const loadedVersions = await shipShieldClient.getVersions(
          ctx.projectKey,
          ctx.dataMode
        );
        if (!mounted) return;
        setVersions(loadedVersions);

        const initialVersion =
          loadedVersions.find((v) => !v.released) ?? loadedVersions[0];
        if (initialVersion) {
          setSelectedVersionId(initialVersion.id);
          await loadReleaseData(
            ctx.projectKey,
            initialVersion.id,
            initialVersion.name,
            ctx.dataMode
          );
        }
      } catch (err) {
        if (mounted) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Initialization failed.'
          );
        }
      } finally {
        if (mounted) setInitializing(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [loadReleaseData]);

  const handleProjectChange = async (nextKey: string) => {
    setSelectedProjectKey(nextKey);
    const loadedVersions = await shipShieldClient.getVersions(nextKey, dataMode);
    setVersions(loadedVersions);
    const nextVersion = loadedVersions.find((v) => !v.released) ?? loadedVersions[0];
    if (nextVersion) {
      setSelectedVersionId(nextVersion.id);
      await loadReleaseData(nextKey, nextVersion.id, nextVersion.name, dataMode);
    }
  };

  const handleVersionChange = async (versionId: string) => {
    setSelectedVersionId(versionId);
    const v = versions.find((item) => item.id === versionId);
    if (v) {
      await loadReleaseData(selectedProjectKey, v.id, v.name, dataMode);
    }
  };

  const handleRefresh = async () => {
    const v = versions.find((item) => item.id === selectedVersionId);
    if (v) {
      await loadReleaseData(selectedProjectKey, v.id, v.name, dataMode, true);
    }
  };

  const handleSwitchMode = async (nextMode: DataMode) => {
    setDataMode(nextMode);
    const updated = await shipShieldClient.saveSettings(
      selectedProjectKey,
      { dataMode: nextMode },
      nextMode
    );
    setSettings(updated);
    const nextProjects = await shipShieldClient.getProjects(nextMode);
    setProjects(nextProjects);
    const firstKey = nextProjects[0]?.key ?? 'NOVA';
    setSelectedProjectKey(firstKey);
    const nextVersions = await shipShieldClient.getVersions(firstKey, nextMode);
    setVersions(nextVersions);
    const v = nextVersions.find((item) => !item.released) ?? nextVersions[0];
    if (v) {
      setSelectedVersionId(v.id);
      await loadReleaseData(firstKey, v.id, v.name, nextMode, true);
    }
  };

  const handlePlanFromFinding = (finding: RiskFinding) => {
    const matchingAction = remediationPlan.find((a) => a.findingId === finding.id);
    setSelectedFinding(null);
    if (matchingAction) {
      setPendingConfirmAction(matchingAction);
    } else {
      setActiveTab('fix-planner');
    }
  };

  const handleConfirmRemediation = async (
    actionId: string,
    editedDraft: ProposedJiraIssue
  ) => {
    setSubmittingRemediation(true);
    try {
      const result = await shipShieldClient.executeRemediationAction(
        actionId,
        editedDraft,
        true,
        dataMode
      );
      setRemediationFeedback(result.message);
      setPendingConfirmAction(null);
      if (assessment) {
        const [nextPlan, nextAudit] = await Promise.all([
          shipShieldClient.generateFixPlan(assessment, dataMode),
          shipShieldClient.getAuditLog(selectedProjectKey, dataMode),
        ]);
        setRemediationPlan(nextPlan);
        setAuditLog(nextAudit);
      }
      setActiveTab('fix-planner');
    } finally {
      setSubmittingRemediation(false);
    }
  };

  const activeVersion = useMemo(
    () => versions.find((v) => v.id === selectedVersionId),
    [versions, selectedVersionId]
  );

  const previousAssessment = history.length > 1 ? history[1] : null;
  const pageTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-[#172033]">
      <DemoDataNotice
        isDemo={assessment?.isDemoData ?? dataMode === 'demo'}
        liveAvailable={liveAvailable}
        onSwitchMode={() => void handleSwitchMode('live')}
      />

      <div className="flex-1 flex min-h-0">
        {/* Left Navigation Sidebar */}
        <aside
          className={`${
            mobileNavOpen ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden'
          } lg:static lg:flex w-64 shrink-0 flex-col bg-[#101828] text-slate-200 border-r border-slate-800`}
        >
          <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-[#6366F1] flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-white" aria-hidden="true" />
              </div>
              <div>
                <div className="font-display font-bold text-base text-white tracking-tight">
                  ShipShield
                </div>
                <div className="text-[11px] text-slate-400">Release Intelligence</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden p-1.5 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#6366F1] text-white'
                      : 'text-slate-300 hover:bg-[#172033] hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-800 text-xs text-slate-400 space-y-1">
            <div className="font-medium text-slate-300">
              Know what&apos;s going to break before you ship.
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              <Activity className="w-3.5 h-3.5 text-indigo-400" aria-hidden="true" />
              <span>
                {dataMode === 'live' ? 'Live Atlassian Forge' : 'Demo Fixtures Active'}
              </span>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header */}
          <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden p-2 rounded-md border border-slate-200 text-[#172033]"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div>
                <h1 className="text-base font-semibold text-[#172033]">{pageTitle}</h1>
                <div className="text-xs text-[#667085] flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[#172033]">{selectedProjectKey}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeVersion?.name ?? 'Select release'}</span>
                  {assessment && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Assessed {assessment.generatedAt.slice(0, 16).replace('T', ' ')} UTC
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {assessment.stale ? 'Stale snapshot' : 'Fresh data'} (
                        {assessment.integrationCoverage}% coverage)
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Select Jira Project"
                value={selectedProjectKey}
                onChange={(e) => void handleProjectChange(e.target.value)}
                className="px-2.5 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-[#172033] bg-white"
              >
                {projects.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.key} — {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select Release Version"
                value={selectedVersionId}
                onChange={(e) => void handleVersionChange(e.target.value)}
                className="px-2.5 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-[#172033] bg-white"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={loadingAssessment}
                onClick={() => void handleRefresh()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingAssessment ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh Assessment</span>
              </button>
            </div>
          </header>

          {/* Main Viewport */}
          <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
            {errorMessage && (
              <div
                role="alert"
                className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 text-xs text-red-900"
              >
                <strong>Assessment Error:</strong> {errorMessage}
              </div>
            )}

            {initializing || (loadingAssessment && !assessment) ? (
              <LoadingSkeletonPanel rows={6} />
            ) : !assessment ? (
              <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-[#667085]">
                Select a Jira project and release version to run a deterministic ShipShield readiness assessment.
              </div>
            ) : (
              <>
                {activeTab === 'overview' && (
                  <OverviewPage
                    assessment={assessment}
                    remediationPlan={remediationPlan}
                    onSelectFinding={setSelectedFinding}
                    onNavigateToFindings={(filter) => {
                      setRiskFilterPreset(filter ?? {});
                      setActiveTab('risks');
                    }}
                    onNavigateToFixPlanner={() => setActiveTab('fix-planner')}
                    onNavigateToAnalyst={() => setActiveTab('analyst')}
                  />
                )}

                {activeTab === 'releases' && (
                  <ReleasesPage
                    projects={projects}
                    selectedProjectKey={selectedProjectKey}
                    versions={versions}
                    selectedVersionId={selectedVersionId}
                    currentAssessment={assessment}
                    loading={loadingAssessment}
                    onSelectProject={(k) => void handleProjectChange(k)}
                    onSelectVersion={(v) => {
                      void handleVersionChange(v.id);
                      setActiveTab('overview');
                    }}
                    onRunAssessment={(v, force) => {
                      setSelectedVersionId(v.id);
                      void loadReleaseData(
                        selectedProjectKey,
                        v.id,
                        v.name,
                        dataMode,
                        force
                      );
                    }}
                  />
                )}

                {activeTab === 'risks' && (
                  <RiskIntelligencePage
                    key={`${assessment.id}-${riskFilterPreset.severity ?? 'all'}-${riskFilterPreset.category ?? 'all'}`}
                    assessment={assessment}
                    initialSeverity={riskFilterPreset.severity ?? 'all'}
                    initialCategory={riskFilterPreset.category ?? 'all'}
                    onSelectFinding={setSelectedFinding}
                  />
                )}

                {activeTab === 'analyst' && (
                  <AiAnalystPage
                    assessment={assessment}
                    previousAssessment={previousAssessment}
                    dataMode={dataMode}
                    onSelectFindingById={setSelectedFinding}
                  />
                )}

                {activeTab === 'fix-planner' && (
                  <FixPlannerPage
                    actions={remediationPlan}
                    auditLog={auditLog}
                    feedbackMessage={remediationFeedback}
                    onPreviewAction={setPendingConfirmAction}
                  />
                )}

                {activeTab === 'integrations' && (
                  <IntegrationsPage
                    assessment={assessment}
                    liveStatusNote={liveStatusNote}
                  />
                )}

                {activeTab === 'history' && (
                  <HistoryPage assessment={assessment} history={history} />
                )}

                {activeTab === 'settings' && (
                  <SettingsPage
                    settings={settings}
                    liveAvailable={liveAvailable}
                    bitbucket={{
                      available: liveAvailable && shipShieldClient.isInForge,
                      connection: bitbucketConnection,
                      onSave: async (input) => {
                        const { connection, test } =
                          await shipShieldClient.saveBitbucketConnection(input);
                        setBitbucketConnection(connection);
                        if (dataMode === 'live') await handleRefresh();
                        return test;
                      },
                      onTest: () => shipShieldClient.testBitbucketConnection(),
                      onClear: async () => {
                        await shipShieldClient.clearBitbucketConnection();
                        setBitbucketConnection(null);
                        if (dataMode === 'live') await handleRefresh();
                      },
                    }}
                    onSave={async (next) => {
                      const merged = await shipShieldClient.saveSettings(
                        selectedProjectKey,
                        next,
                        dataMode
                      );
                      setSettings(merged);
                      if (next.dataMode && next.dataMode !== dataMode) {
                        await handleSwitchMode(next.dataMode);
                      }
                    }}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      <EvidenceDrawer
        finding={selectedFinding}
        onClose={() => setSelectedFinding(null)}
        onPlanRemediation={handlePlanFromFinding}
      />

      <RemediationConfirmModal
        key={pendingConfirmAction?.id ?? 'closed'}
        action={pendingConfirmAction}
        isDemoMode={dataMode === 'demo'}
        submitting={submittingRemediation}
        onCancel={() => setPendingConfirmAction(null)}
        onConfirm={(id, draft) => void handleConfirmRemediation(id, draft)}
      />
    </div>
  );
}
