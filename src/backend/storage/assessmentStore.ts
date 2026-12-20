import { kvs } from '@forge/kvs';
import { DEFAULT_SETTINGS } from '../../shared/constants/scoring';
import type {
  AssessmentHistoryEntry,
  AuditLogEntry,
  ReleaseAssessment,
  ShipShieldSettings,
} from '../../shared/types/release';

const MAX_HISTORY_ENTRIES = 25;
const MAX_AUDIT_ENTRIES = 50;

function assessmentKey(projectKey: string, versionId: string): string {
  return `assessment:${projectKey}:${versionId}`;
}

function historyKey(projectKey: string, versionId: string): string {
  return `history:${projectKey}:${versionId}`;
}

function auditKey(projectKey: string): string {
  return `audit:${projectKey}`;
}

function settingsKey(projectKey: string): string {
  return `settings:${projectKey}`;
}

export async function saveReleaseAssessment(assessment: ReleaseAssessment): Promise<void> {
  await kvs.set(assessmentKey(assessment.projectKey, assessment.versionId), assessment);

  const hKey = historyKey(assessment.projectKey, assessment.versionId);
  const existing = (await kvs.get<AssessmentHistoryEntry[]>(hKey)) ?? [];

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
    isDemoData: assessment.isDemoData,
    topFindingIds: assessment.risks.slice(0, 3).map((r) => r.id),
  };

  const nextHistory = [entry, ...existing.filter((e) => e.id !== entry.id)].slice(
    0,
    MAX_HISTORY_ENTRIES
  );
  await kvs.set(hKey, nextHistory);
}

export async function getLatestReleaseAssessment(
  projectKey: string,
  versionId: string
): Promise<ReleaseAssessment | null> {
  const result = await kvs.get<ReleaseAssessment>(assessmentKey(projectKey, versionId));
  return result ?? null;
}

export async function getAssessmentHistory(
  projectKey: string,
  versionId: string
): Promise<AssessmentHistoryEntry[]> {
  const result = await kvs.get<AssessmentHistoryEntry[]>(historyKey(projectKey, versionId));
  return result ?? [];
}

export async function appendAuditLog(entry: AuditLogEntry): Promise<void> {
  const key = auditKey(entry.projectKey);
  const existing = (await kvs.get<AuditLogEntry[]>(key)) ?? [];
  const next = [entry, ...existing].slice(0, MAX_AUDIT_ENTRIES);
  await kvs.set(key, next);
}

export async function getAuditLog(projectKey: string): Promise<AuditLogEntry[]> {
  return (await kvs.get<AuditLogEntry[]>(auditKey(projectKey))) ?? [];
}

export async function getProjectSettings(projectKey: string): Promise<ShipShieldSettings> {
  const stored = await kvs.get<Partial<ShipShieldSettings>>(settingsKey(projectKey));
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
}

export async function saveProjectSettings(
  projectKey: string,
  settings: Partial<ShipShieldSettings>
): Promise<ShipShieldSettings> {
  const current = await getProjectSettings(projectKey);
  const merged = { ...current, ...settings };
  await kvs.set(settingsKey(projectKey), merged);
  return merged;
}
