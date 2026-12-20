import { answerReleaseQuestion } from '../../backend/engine/analyst';
import { generateRemediationPlan } from '../../backend/engine/fix-planner';
import { evaluateReleaseRisk } from '../../backend/engine/risk-engine';
import { DEFAULT_SETTINGS } from '../../shared/constants/scoring';
import {
  DEMO_HISTORY_SEED,
  DEMO_PROJECTS,
  DEMO_RELEASE_INPUTS,
  DEMO_VERSIONS,
} from '../../shared/fixtures/novaDemoData';
import type {
  AnalystQueryRequest,
  AnalystQueryResponse,
  AssessmentHistoryEntry,
  AuditLogEntry,
  BitbucketConnectionInput,
  BitbucketConnectionSettings,
  BitbucketConnectionTestResult,
  DataMode,
  ProjectSummary,
  ProposedJiraIssue,
  ReleaseAssessment,
  ReleaseVersion,
  RemediationAction,
  ShipShieldSettings,
} from '../../shared/types/release';

type ForgeBridgeModule = typeof import('@forge/bridge');

let cachedBridgeModule: ForgeBridgeModule | null = null;

function hasForgeBridgeGlobal(): boolean {
  const g = globalThis as unknown as {
    __bridge?: { callBridge?: unknown };
  };
  return Boolean(g?.__bridge && typeof g.__bridge.callBridge === 'function');
}

async function getForgeBridge(): Promise<ForgeBridgeModule | null> {
  if (!hasForgeBridgeGlobal()) return null;
  if (!cachedBridgeModule) {
    cachedBridgeModule = await import('@forge/bridge');
  }
  return cachedBridgeModule;
}

const STORAGE_KEYS = {
  HISTORY: 'shipshield:demo:history',
  AUDIT: 'shipshield:demo:audit',
  SETTINGS: 'shipshield:settings',
  CREATED_REMEDIATIONS: 'shipshield:demo:remediations',
} as const;

export interface InitialRuntimeContext {
  inForgeIframe: boolean;
  dataMode: DataMode;
  projectKey: string;
  projects: ProjectSummary[];
  siteUrl?: string;
  settings: ShipShieldSettings;
  liveAvailable: boolean;
  liveStatusNote: string;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in constrained iframes
  }
}

async function detectForgeRuntime(): Promise<{
  inForge: boolean;
  siteUrl?: string;
  projectKey?: string;
}> {
  try {
    const bridge = await getForgeBridge();
    if (!bridge) return { inForge: false };

    const contextPromise = bridge.view.getContext();
    const timeoutPromise = new Promise<null>((resolve) =>
      // Slow mobile networks need longer, or the app drops into demo data.
      setTimeout(() => resolve(null), 5000)
    );
    const ctx = await Promise.race([contextPromise, timeoutPromise]);
    if (ctx && typeof ctx === 'object' && 'cloudId' in ctx) {
      const ext = ctx.extension as { project?: { key?: string } } | undefined;
      return {
        inForge: true,
        siteUrl: ctx.siteUrl,
        projectKey: ext?.project?.key,
      };
    }
    return { inForge: false };
  } catch {
    return { inForge: false };
  }
}

async function invokeResolver<T>(
  functionKey: string,
  payload?: Record<string, unknown>
): Promise<T> {
  const bridge = await getForgeBridge();
  if (!bridge) {
    throw new Error('Atlassian Forge Custom UI bridge is not active in this browser context.');
  }
  const res = await bridge.invoke<T>(functionKey, payload);
  if (
    res &&
    typeof res === 'object' &&
    'data' in res &&
    'metadata' in res
  ) {
    return (res as { data: T }).data;
  }
  return res as T;
}

export class ShipShieldClient {
  private inForge = false;
  private siteUrl: string | undefined;

  async initialize(): Promise<InitialRuntimeContext> {
    const runtime = await detectForgeRuntime();
    this.inForge = runtime.inForge;
    this.siteUrl = runtime.siteUrl;

    const savedSettings = readLocalJson<ShipShieldSettings>(
      STORAGE_KEYS.SETTINGS,
      DEFAULT_SETTINGS
    );

    if (this.inForge) {
      try {
        const res = await invokeResolver<{
          projectKey: string | null;
          siteUrl?: string;
          projects: ProjectSummary[];
          settings: ShipShieldSettings | null;
        }>('getInitialContext');

        const activeSettings = res.settings ?? { ...savedSettings, dataMode: 'live' };
        const effectiveMode: DataMode =
          savedSettings.dataMode === 'demo' ? 'demo' : 'live';

        return {
          inForgeIframe: true,
          dataMode: effectiveMode,
          projectKey:
            effectiveMode === 'demo'
              ? 'NOVA'
              : res.projectKey ?? res.projects[0]?.key ?? 'NOVA',
          projects: effectiveMode === 'demo' ? DEMO_PROJECTS : res.projects,
          siteUrl: res.siteUrl ?? this.siteUrl,
          settings: { ...activeSettings, dataMode: effectiveMode },
          liveAvailable: true,
          liveStatusNote: 'Connected to Atlassian Forge runtime (@forge/bridge).',
        };
      } catch (err) {
        return {
          inForgeIframe: true,
          dataMode: 'demo',
          projectKey: 'NOVA',
          projects: DEMO_PROJECTS,
          siteUrl: this.siteUrl,
          settings: { ...savedSettings, dataMode: 'demo' },
          liveAvailable: false,
          liveStatusNote: `Forge resolver unavailable (${err instanceof Error ? err.message : 'bridge error'}). Using clearly labeled DEMO DATA.`,
        };
      }
    }

    return {
      inForgeIframe: false,
      dataMode: 'demo',
      projectKey: 'NOVA',
      projects: DEMO_PROJECTS,
      settings: { ...savedSettings, dataMode: 'demo' },
      liveAvailable: false,
      liveStatusNote:
        'Running outside Atlassian Forge iframe (standalone preview). Live Jira/Confluence APIs require deployment into an Atlassian Cloud site via `forge deploy`.',
    };
  }

  async getProjects(mode: DataMode): Promise<ProjectSummary[]> {
    if (mode === 'live' && this.inForge) {
      return invokeResolver<ProjectSummary[]>('getProjects');
    }
    return DEMO_PROJECTS;
  }

  async getVersions(projectKey: string, mode: DataMode): Promise<ReleaseVersion[]> {
    if (mode === 'live' && this.inForge) {
      return invokeResolver<ReleaseVersion[]>('getVersions', { projectKey });
    }
    return DEMO_VERSIONS.filter((v) => v.projectKey === projectKey || projectKey === 'NOVA');
  }

  async assessRelease(
    projectKey: string,
    versionId: string,
    versionName: string,
    mode: DataMode,
    forceRefresh = false
  ): Promise<ReleaseAssessment> {
    if (mode === 'live' && this.inForge) {
      return invokeResolver<ReleaseAssessment>('assessRelease', {
        projectKey,
        versionId,
        versionName,
        forceRefresh,
      });
    }

    const fixture = DEMO_RELEASE_INPUTS[versionId] ?? DEMO_RELEASE_INPUTS['25000'];
    const nowIso = forceRefresh ? new Date().toISOString() : '2026-12-14T08:35:00Z';
    const assessment = evaluateReleaseRisk(fixture, nowIso);

    // Record into local demo history
    const historyKey = `${STORAGE_KEYS.HISTORY}:${projectKey}:${fixture.versionId}`;
    const seed = fixture.versionId === '25000' ? DEMO_HISTORY_SEED : [];
    const existing = readLocalJson<AssessmentHistoryEntry[]>(historyKey, seed);
    const entry: AssessmentHistoryEntry = {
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
      isDemoData: true,
      topFindingIds: assessment.risks.slice(0, 3).map((r) => r.id),
    };
    const nextHistory = [entry, ...existing.filter((e) => e.id !== entry.id)].slice(0, 20);
    writeLocalJson(historyKey, nextHistory);

    if (forceRefresh) {
      this.appendDemoAudit({
        id: `audit-demo-${Date.now()}`,
        timestamp: assessment.generatedAt,
        actor: 'Demo Reviewer',
        actionType: 'ASSESSMENT_RUN',
        projectKey,
        versionName: assessment.versionName,
        summary: `Re-evaluated ${assessment.versionName} (Demo): ${assessment.decision}, Readiness ${assessment.readinessScore ?? 'N/A'}/100`,
        confirmedByUser: false,
        isDemoData: true,
      });
    }

    return assessment;
  }

  async getAssessmentHistory(
    projectKey: string,
    versionId: string,
    mode: DataMode
  ): Promise<AssessmentHistoryEntry[]> {
    if (mode === 'live' && this.inForge) {
      return invokeResolver<AssessmentHistoryEntry[]>('getAssessmentHistory', {
        projectKey,
        versionId,
      });
    }
    const seed = versionId === '25000' ? DEMO_HISTORY_SEED : [];
    return readLocalJson<AssessmentHistoryEntry[]>(
      `${STORAGE_KEYS.HISTORY}:${projectKey}:${versionId}`,
      seed
    );
  }

  async askReleaseAnalyst(
    request: AnalystQueryRequest,
    mode: DataMode
  ): Promise<AnalystQueryResponse> {
    if (mode === 'live' && this.inForge) {
      return invokeResolver<AnalystQueryResponse>(
        'askReleaseAnalyst',
        request as unknown as Record<string, unknown>
      );
    }
    return answerReleaseQuestion(request);
  }

  async generateFixPlan(
    assessment: ReleaseAssessment,
    mode: DataMode
  ): Promise<RemediationAction[]> {
    const actions =
      mode === 'live' && this.inForge
        ? await invokeResolver<RemediationAction[]>('generateFixPlan', { assessment })
        : generateRemediationPlan(assessment);

    const createdMap = readLocalJson<
      Record<string, { key: string; executedAt: string }>
    >(STORAGE_KEYS.CREATED_REMEDIATIONS, {});

    return actions.map((action) => {
      const created = createdMap[action.id];
      if (!created) return action;
      return {
        ...action,
        status: 'created',
        createdJiraKey: created.key,
        executedAt: created.executedAt,
      };
    });
  }

  async executeRemediationAction(
    actionId: string,
    draft: ProposedJiraIssue,
    confirmed: boolean,
    mode: DataMode
  ): Promise<{
    status: 'PREVIEW_REQUIRED' | 'CREATED';
    createdJiraKey?: string;
    createdJiraUrl?: string;
    message: string;
  }> {
    if (!confirmed) {
      return {
        status: 'PREVIEW_REQUIRED',
        message: 'Explicit user confirmation is required before creating a Jira task.',
      };
    }

    if (mode === 'live' && this.inForge) {
      return invokeResolver('executeRemediationAction', {
        actionId,
        draft,
        confirmed,
      });
    }

    // In Demo Mode, simulate authorized creation clearly labeled as demo action
    const demoKey = `${draft.projectKey}-${Math.floor(500 + Math.random() * 400)}`;
    const executedAt = new Date().toISOString();
    const createdMap = readLocalJson<
      Record<string, { key: string; executedAt: string }>
    >(STORAGE_KEYS.CREATED_REMEDIATIONS, {});
    createdMap[actionId] = { key: demoKey, executedAt };
    writeLocalJson(STORAGE_KEYS.CREATED_REMEDIATIONS, createdMap);

    this.appendDemoAudit({
      id: `audit-demo-${Date.now()}`,
      timestamp: executedAt,
      actor: 'Demo Reviewer',
      actionType: 'REMEDIATION_CREATED',
      projectKey: draft.projectKey,
      targetKey: demoKey,
      summary: `[Demo Simulation] Confirmed creation of ${draft.issueType} ${demoKey}: ${draft.summary}`,
      confirmedByUser: true,
      isDemoData: true,
    });

    return {
      status: 'CREATED',
      createdJiraKey: demoKey,
      message: `Demo confirmation recorded: simulated Jira ${draft.issueType} ${demoKey} (no live Atlassian write in Demo Mode).`,
    };
  }

  async getAuditLog(projectKey: string, mode: DataMode): Promise<AuditLogEntry[]> {
    if (mode === 'live' && this.inForge) {
      return invokeResolver<AuditLogEntry[]>('getAuditLog', { projectKey });
    }
    return readLocalJson<AuditLogEntry[]>(`${STORAGE_KEYS.AUDIT}:${projectKey}`, []);
  }

  async saveSettings(
    projectKey: string,
    settings: Partial<ShipShieldSettings>,
    mode: DataMode
  ): Promise<ShipShieldSettings> {
    const current = readLocalJson<ShipShieldSettings>(
      STORAGE_KEYS.SETTINGS,
      DEFAULT_SETTINGS
    );
    const merged = { ...current, ...settings };
    writeLocalJson(STORAGE_KEYS.SETTINGS, merged);

    if (mode === 'live' && this.inForge) {
      return invokeResolver<ShipShieldSettings>('saveSettings', {
        projectKey,
        settings: merged,
      });
    }
    return merged;
  }

  get isInForge(): boolean {
    return this.inForge;
  }

  async getBitbucketConnection(): Promise<BitbucketConnectionSettings | null> {
    if (!this.inForge) return null;
    const raw = await invokeResolver<Partial<BitbucketConnectionSettings> | null>(
      'getBitbucketConnection'
    );
    if (!raw || typeof raw.workspace !== 'string' || !Array.isArray(raw.repositories)) {
      return null;
    }
    return {
      workspace: raw.workspace,
      repositories: raw.repositories,
      email: typeof raw.email === 'string' ? raw.email : '',
      tokenSaved: Boolean(raw.tokenSaved),
    };
  }

  async saveBitbucketConnection(
    connection: BitbucketConnectionInput
  ): Promise<{
    connection: BitbucketConnectionSettings;
    test: BitbucketConnectionTestResult;
  }> {
    if (!this.inForge) {
      throw new Error('Open ShipShield inside a Jira site to connect Bitbucket.');
    }
    return invokeResolver('saveBitbucketConnection', {
      connection: connection as unknown as Record<string, unknown>,
    });
  }

  async testBitbucketConnection(): Promise<BitbucketConnectionTestResult> {
    if (!this.inForge) {
      throw new Error('Open ShipShield inside a Jira site to test Bitbucket.');
    }
    return invokeResolver<BitbucketConnectionTestResult>('testBitbucketConnection');
  }

  async clearBitbucketConnection(): Promise<void> {
    if (!this.inForge) return;
    await invokeResolver('clearBitbucketConnection');
  }

  private appendDemoAudit(entry: AuditLogEntry): void {
    const key = `${STORAGE_KEYS.AUDIT}:${entry.projectKey}`;
    const existing = readLocalJson<AuditLogEntry[]>(key, []);
    writeLocalJson(key, [entry, ...existing].slice(0, 30));
  }
}

export const shipShieldClient = new ShipShieldClient();
