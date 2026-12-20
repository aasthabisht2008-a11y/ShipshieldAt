
import type {
  IntegrationStatus,
  NormalizedReleaseInput,
  ReleaseAssessment,
} from '../../shared/types/release';

import { evaluateReleaseRisk } from '../engine/risk-engine';
import { fetchBitbucketCloud } from '../integrations/bitbucket/bitbucketClient';
import { fetchConfluenceReleaseDocs } from '../integrations/confluence/confluenceClient';
import {
  fetchAccessibleJiraProjects,
  fetchJiraProjectVersions,
  fetchJiraReleaseIssues,
} from '../integrations/jira/jiraClient';
import { getBitbucketConfig } from '../storage/bitbucketConfigStore';
import {
  appendAuditLog,
  getLatestReleaseAssessment,
  getProjectSettings,
  saveReleaseAssessment,
} from '../storage/assessmentStore';

export interface RunLiveAssessmentOptions {
  projectKey: string;
  versionId?: string;
  versionName?: string;
  siteBaseUrl?: string;
  actorAccountId?: string;
  forceRefresh?: boolean;
}

function getBitbucketErrorStatus(error: unknown): IntegrationStatus {
  const message =
    error instanceof Error
      ? error.message
      : 'Unable to retrieve Bitbucket data. Check the integration configuration and permissions.';

  return {
    platform: 'bitbucket',
    label: 'Bitbucket Cloud',
    connectionStatus: 'error',
    permissionStatus: 'not_configured',
    lastSuccessfulSync: null,
    lastError: message,
    dataCoverage: 0,
    freshnessMinutes: null,
    sourceMechanism: 'Bitbucket Cloud REST API',
    limitationNote:
      'Check the workspace, repositories, API token, and token permissions in ShipShield Settings > Bitbucket Cloud connection.',
  };
}

export async function runLiveReleaseAssessment(
  options: RunLiveAssessmentOptions
): Promise<ReleaseAssessment> {
  const {
    projectKey,
    siteBaseUrl,
    actorAccountId,
    forceRefresh = false,
  } = options;

  const settings = await getProjectSettings(projectKey);
  const bitbucketConfig = await getBitbucketConfig().catch(() => null);

  const [projects, versions] = await Promise.all([
    fetchAccessibleJiraProjects().catch(() => []),
    fetchJiraProjectVersions(projectKey).catch(() => []),
  ]);

  const project = projects.find((p) => p.key === projectKey);

  const selectedVersion =
    versions.find(
      (v) => v.id === options.versionId || v.name === options.versionName
    ) ??
    versions.find((v) => !v.released) ??
    versions[0];

  const versionId = selectedVersion?.id ?? options.versionId ?? 'unversioned';
  const versionName = selectedVersion?.name ?? options.versionName ?? versionId;

  if (!forceRefresh) {
    const cached = await getLatestReleaseAssessment(projectKey, versionId);

    // Never reuse a result with a failed integration, so fixes show up at once.
    const hadFailure = cached?.integrationStatus.some(
      (i) => i.connectionStatus === 'error' || i.connectionStatus === 'permission_denied'
    );

    // A connection added after the cached run must not be hidden by the cache.
    const bitbucketJustConnected =
      Boolean(bitbucketConfig) &&
      cached?.integrationStatus.some(
        (i) => i.platform === 'bitbucket' && i.connectionStatus === 'disconnected'
      );

    if (cached && !cached.stale && !hadFailure && !bitbucketJustConnected) {
      const ageMinutes = Math.round(
        (Date.now() - Date.parse(cached.generatedAt)) / 60_000
      );

      if (ageMinutes < settings.staleAssessmentThresholdMinutes) {
        return cached;
      }
    }
  }

  const jiraResult = await fetchJiraReleaseIssues(
    projectKey,
    versionName,
    siteBaseUrl
  );

  // Retrieve pull requests and pipeline information directly from Bitbucket.
  const bitbucketResult = await fetchBitbucketCloud(
    jiraResult.issues,
    settings.requiredPrApprovals,
    bitbucketConfig
  ).catch((error: unknown) => ({
    pullRequests: [],
    pipelines: [],
    status: getBitbucketErrorStatus(error),
  }));

  const confluenceResult = settings.enableConfluenceChecks
    ? await fetchConfluenceReleaseDocs(projectKey, versionName, siteBaseUrl)
    : {
        docs: [],
        status: {
          platform: 'confluence' as const,
          label: 'Confluence Cloud',
          connectionStatus: 'disconnected' as const,
          permissionStatus: 'not_configured' as const,
          lastSuccessfulSync: null,
          lastError: 'Confluence checks disabled in ShipShield settings.',
          dataCoverage: 0,
          freshnessMinutes: null,
          sourceMechanism: '@forge/api asUser().requestConfluence CQL',
        },
      };

  const rovoStatus: IntegrationStatus = {
    platform: 'rovo',
    label: 'Atlassian Rovo Agent & MCP',
    connectionStatus: 'connected',
    permissionStatus: 'granted',
    lastSuccessfulSync: new Date().toISOString(),
    lastError: null,
    dataCoverage: 100,
    freshnessMinutes: 0,
    sourceMechanism: 'Forge rovo:agent + rovo:mcp actions',
  };

  const normalizedInput: NormalizedReleaseInput = {
    projectKey,
    projectName: project?.name ?? projectKey,
    versionId,
    versionName,
    releaseDate: selectedVersion?.releaseDate,
    released: Boolean(selectedVersion?.released),
    issues: jiraResult.issues,
    pullRequests: bitbucketResult.pullRequests,
    pipelines: bitbucketResult.pipelines,
    confluenceDocs: confluenceResult.docs,
    integrations: [
      jiraResult.status,
      bitbucketResult.status,
      confluenceResult.status,
      rovoStatus,
    ],
    isDemoData: false,
  };

  const assessment = evaluateReleaseRisk(
    normalizedInput,
    new Date().toISOString()
  );

  await saveReleaseAssessment(assessment).catch(() => undefined);

  await appendAuditLog({
    id: `audit-${Date.now()}`,
    timestamp: assessment.generatedAt,
    actor: actorAccountId ?? 'forge-user',
    actionType: 'ASSESSMENT_RUN',
    projectKey,
    versionName,
    summary: `Assessed ${versionName}: ${assessment.decision} (Readiness ${
      assessment.readinessScore ?? 'N/A'
    }/100, Coverage ${assessment.integrationCoverage}%)`,
    confirmedByUser: false,
    isDemoData: false,
  }).catch(() => undefined);

  return assessment;
}
