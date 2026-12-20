import type {
  IntegrationStatus,
  RiskCategory,
  RiskFinding,
  RiskSeverity,
} from '../../shared/types/release';

const SEVERITY_RANK: Record<RiskSeverity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Deduplicates findings sharing the same canonical category + sourceId.
 * When duplicates arise from overlapping detection heuristics, retains the
 * higher-severity / higher-confidence record and merges evidenceDetails.
 */
export function deduplicateFindings(findings: RiskFinding[]): RiskFinding[] {
  const map = new Map<string, RiskFinding>();

  for (const finding of findings) {
    const dedupeKey = `${finding.category}:${finding.sourcePlatform}:${finding.sourceId}`;
    const existing = map.get(dedupeKey);

    if (!existing) {
      map.set(dedupeKey, {
        ...finding,
        evidenceDetails: Array.from(new Set(finding.evidenceDetails)),
      });
      continue;
    }

    const keepIncoming =
      SEVERITY_RANK[finding.severity] > SEVERITY_RANK[existing.severity] ||
      (SEVERITY_RANK[finding.severity] === SEVERITY_RANK[existing.severity] &&
        finding.contribution > existing.contribution);

    const primary = keepIncoming ? finding : existing;
    const secondary = keepIncoming ? existing : finding;

    map.set(dedupeKey, {
      ...primary,
      isCriticalBlocker: Boolean(primary.isCriticalBlocker || secondary.isCriticalBlocker),
      confidence: Math.max(primary.confidence, secondary.confidence),
      evidenceDetails: Array.from(
        new Set([...primary.evidenceDetails, ...secondary.evidenceDetails])
      ),
    });
  }

  return Array.from(map.values()).sort((a, b) => {
    const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (sevDiff !== 0) return sevDiff;
    const contribDiff = b.contribution - a.contribution;
    if (contribDiff !== 0) return contribDiff;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Computes integration coverage (0..100) weighted by platform importance to release readiness.
 * Jira (45%), Bitbucket / DevInfo (35%), Confluence (20%).
 */
export function computeIntegrationCoverage(integrations: IntegrationStatus[]): number {
  const weights: Record<string, number> = {
    jira: 0.45,
    bitbucket: 0.35,
    confluence: 0.2,
  };

  let weightedCoverage = 0;
  let totalWeight = 0;

  for (const [platform, weight] of Object.entries(weights)) {
    totalWeight += weight;
    const integration = integrations.find((i) => i.platform === platform);
    if (!integration) continue;
    weightedCoverage += Math.max(0, Math.min(100, integration.dataCoverage)) * weight;
  }

  if (totalWeight === 0) return 0;
  return Math.round(weightedCoverage / totalWeight);
}

/**
 * Computes overall assessment confidence (0..100) separately from readiness.
 * Penalizes missing/disconnected integrations, partial permissions, and stale syncs.
 */
export function computeAssessmentConfidence(
  integrations: IntegrationStatus[],
  findings: RiskFinding[],
  staleThresholdMinutes = 60
): number | null {
  const jira = integrations.find((i) => i.platform === 'jira');
  if (!jira || jira.connectionStatus === 'disconnected' || jira.connectionStatus === 'error' || jira.connectionStatus === 'permission_denied') {
    return null;
  }

  const coverage = computeIntegrationCoverage(integrations);

  let freshnessPenalty = 0;
  let availabilityPenalty = 0;
  for (const integration of integrations) {
    if (integration.platform === 'rovo') continue;
    if (
      integration.connectionStatus === 'permission_denied' ||
      integration.connectionStatus === 'error' ||
      integration.connectionStatus === 'disconnected'
    ) {
      availabilityPenalty += 8;
    } else if (integration.connectionStatus === 'partial') {
      availabilityPenalty += 4;
    }
    if (integration.connectionStatus === 'connected' && integration.freshnessMinutes !== null) {
      if (integration.freshnessMinutes > staleThresholdMinutes) {
        freshnessPenalty += 5;
      }
    }
  }

  const avgFindingConfidence =
    findings.length > 0
      ? findings.reduce((acc, f) => acc + f.confidence, 0) / findings.length
      : 92;

  const rawConfidence = Math.round(
    coverage * 0.72 + avgFindingConfidence * 0.28 - freshnessPenalty - availabilityPenalty
  );
  return Math.max(15, Math.min(99, rawConfidence));
}

export function collectMissingDataNotices(integrations: IntegrationStatus[]): string[] {
  const notices: string[] = [];

  for (const integration of integrations) {
    if (integration.platform === 'rovo') continue;
    if (integration.connectionStatus === 'connected' && integration.dataCoverage >= 90) continue;

    if (integration.connectionStatus === 'permission_denied') {
      notices.push(
        `${integration.label}: Permission denied (${integration.lastError ?? 'missing scope or project access'}). Risks in this domain cannot be verified.`
      );
    } else if (integration.connectionStatus === 'partial') {
      notices.push(
        `${integration.label}: Partial coverage (${integration.dataCoverage}%). ${integration.lastError ?? 'Some records were inaccessible.'}`
      );
    } else if (integration.connectionStatus === 'disconnected' || integration.connectionStatus === 'error') {
      notices.push(
        `${integration.label}: Unavailable (${integration.lastError ?? 'not connected'}). Missing data does not mean zero risk.`
      );
    } else if (integration.connectionStatus === 'unsupported') {
      notices.push(
        `${integration.label}: Direct Forge scope unsupported. ${integration.limitationNote ?? ''}`.trim()
      );
    }
  }

  return notices;
}

export function isCategoryDataAvailable(
  category: RiskCategory,
  integrations: IntegrationStatus[]
): boolean {
  const getStatus = (platform: IntegrationStatus['platform']) =>
    integrations.find((i) => i.platform === platform);

  if (
    category === 'critical_bugs' ||
    category === 'high_bugs' ||
    category === 'blocked_dependencies'
  ) {
    const jira = getStatus('jira');
    return Boolean(
      jira &&
        (jira.connectionStatus === 'connected' || jira.connectionStatus === 'partial') &&
        jira.dataCoverage > 0
    );
  }

  if (
    category === 'risky_pull_requests' ||
    category === 'failed_pipelines' ||
    category === 'missing_reviews'
  ) {
    const bb = getStatus('bitbucket');
    return Boolean(
      bb &&
        (bb.connectionStatus === 'connected' || bb.connectionStatus === 'partial') &&
        bb.dataCoverage > 0
    );
  }

  if (category === 'documentation_inconsistencies') {
    const conf = getStatus('confluence');
    return Boolean(
      conf &&
        (conf.connectionStatus === 'connected' || conf.connectionStatus === 'partial') &&
        conf.dataCoverage > 0
    );
  }

  return false;
}
