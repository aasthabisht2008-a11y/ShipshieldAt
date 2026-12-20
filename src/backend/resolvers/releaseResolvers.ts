import Resolver from '@forge/resolver';
import type {
  AssessmentHistoryEntry,
  BitbucketConnectionInput,
  BitbucketConnectionTestResult,
  ProposedJiraIssue,
  ReleaseAssessment,
  ShipShieldSettings,
} from '../../shared/types/release';
import { executeConfirmedRemediation } from '../actions/remediationService';
import { answerReleaseQuestion } from '../engine/analyst';
import { generateRemediationPlan } from '../engine/fix-planner';
import {
  fetchAccessibleJiraProjects,
  fetchJiraProjectVersions,
} from '../integrations/jira/jiraClient';
import { fetchBitbucketCloud } from '../integrations/bitbucket/bitbucketClient';
import { runLiveReleaseAssessment } from '../services/releaseAssessmentService';
import {
  clearBitbucketConnection,
  getBitbucketConfig,
  getBitbucketConnectionSettings,
  saveBitbucketConnection,
} from '../storage/bitbucketConfigStore';
import {
  getAssessmentHistory,
  getAuditLog,
  getLatestReleaseAssessment,
  getProjectSettings,
  saveProjectSettings,
} from '../storage/assessmentStore';

async function testStoredBitbucketConnection(): Promise<BitbucketConnectionTestResult> {
  const config = await getBitbucketConfig();
  if (!config) {
    const { status } = await fetchBitbucketCloud([], 2, null);
    return { ok: false, message: 'Bitbucket is not connected.', status };
  }
  const { status } = await fetchBitbucketCloud([], 2, config);
  const ok = status.connectionStatus === 'connected';
  return {
    ok,
    message: ok
      ? `Connected. ShipShield can read ${config.repositories.length} repositor${config.repositories.length === 1 ? 'y' : 'ies'} in ${config.workspace}.`
      : status.lastError ?? 'Bitbucket connection failed.',
    status,
  };
}

export function createReleaseResolver() {
  const resolver = new Resolver();

  resolver.define('getInitialContext', async ({ context }) => {
    const projectKey =
      (context.extension?.project as { key?: string } | undefined)?.key ?? null;
    const siteUrl = context.siteUrl;
    const projects = await fetchAccessibleJiraProjects().catch(() => []);
    const activeProjectKey = projectKey ?? projects[0]?.key ?? null;
    const settings = activeProjectKey
      ? await getProjectSettings(activeProjectKey).catch(() => null)
      : null;

    return {
      environment: 'forge',
      projectKey: activeProjectKey,
      siteUrl,
      projects,
      settings,
    };
  });

  resolver.define('getProjects', async () => {
    return fetchAccessibleJiraProjects();
  });

  resolver.define<{ projectKey: string }>('getVersions', async ({ payload }) => {
    if (!payload?.projectKey) {
      throw new Error('projectKey is required');
    }
    return fetchJiraProjectVersions(payload.projectKey);
  });

  resolver.define<{
    projectKey: string;
    versionId?: string;
    versionName?: string;
    forceRefresh?: boolean;
  }>('assessRelease', async ({ payload, context }) => {
    if (!payload?.projectKey) {
      throw new Error('projectKey is required');
    }
    return runLiveReleaseAssessment({
      projectKey: payload.projectKey,
      versionId: payload.versionId,
      versionName: payload.versionName,
      forceRefresh: Boolean(payload.forceRefresh),
      siteBaseUrl: context.siteUrl,
      actorAccountId: context.accountId,
    });
  });

  resolver.define<{ projectKey: string; versionId: string }>(
    'getLatestAssessment',
    async ({ payload }) => {
      if (!payload?.projectKey || !payload?.versionId) return null;
      return getLatestReleaseAssessment(payload.projectKey, payload.versionId);
    }
  );

  resolver.define<{ projectKey: string; versionId: string }>(
    'getAssessmentHistory',
    async ({ payload }) => {
      if (!payload?.projectKey || !payload?.versionId) return [];
      return getAssessmentHistory(payload.projectKey, payload.versionId);
    }
  );

  resolver.define<{
    question: string;
    assessment: ReleaseAssessment;
    previousAssessment?: AssessmentHistoryEntry | null;
  }>('askReleaseAnalyst', async ({ payload }) => {
    if (!payload?.question || !payload?.assessment) {
      throw new Error('question and assessment are required');
    }
    return answerReleaseQuestion(payload);
  });

  resolver.define<{ assessment: ReleaseAssessment }>(
    'generateFixPlan',
    async ({ payload }) => {
      if (!payload?.assessment) {
        throw new Error('assessment is required');
      }
      return generateRemediationPlan(payload.assessment);
    }
  );

  resolver.define<{
    actionId: string;
    draft: ProposedJiraIssue;
    confirmed: boolean;
  }>('executeRemediationAction', async ({ payload, context }) => {
    return executeConfirmedRemediation({
      actionId: payload.actionId,
      draft: payload.draft,
      confirmed: payload.confirmed === true,
      actorAccountId: context.accountId,
      siteBaseUrl: context.siteUrl,
    });
  });

  resolver.define<{ projectKey: string }>('getAuditLog', async ({ payload }) => {
    if (!payload?.projectKey) return [];
    return getAuditLog(payload.projectKey);
  });

  resolver.define<{ projectKey: string }>('getSettings', async ({ payload }) => {
    if (!payload?.projectKey) throw new Error('projectKey is required');
    return getProjectSettings(payload.projectKey);
  });

  resolver.define<{ projectKey: string; settings: Partial<ShipShieldSettings> }>(
    'saveSettings',
    async ({ payload }) => {
      if (!payload?.projectKey) throw new Error('projectKey is required');
      return saveProjectSettings(payload.projectKey, payload.settings);
    }
  );

  resolver.define('getBitbucketConnection', async () =>
    getBitbucketConnectionSettings()
  );

  resolver.define<{ connection: BitbucketConnectionInput }>(
    'saveBitbucketConnection',
    async ({ payload }) => {
      if (!payload?.connection) throw new Error('connection is required');
      const connection = await saveBitbucketConnection(payload.connection);
      const test = await testStoredBitbucketConnection();
      return { connection, test };
    }
  );

  resolver.define('testBitbucketConnection', async () =>
    testStoredBitbucketConnection()
  );

  resolver.define('clearBitbucketConnection', async () => {
    await clearBitbucketConnection();
    return null;
  });

  return resolver.getDefinitions();
}
