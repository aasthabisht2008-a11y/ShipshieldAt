
import type {
  IntegrationStatus,
  NormalizedJiraIssue,
  NormalizedPipelineRun,
  NormalizedPullRequest,
} from '../../../shared/types/release';

export interface BitbucketFetchResult {
  pullRequests: NormalizedPullRequest[];
  pipelines: NormalizedPipelineRun[];
  status: IntegrationStatus;
}

interface BitbucketPage<T> {
  values?: T[];
  next?: string;
}

interface BitbucketUser {
  display_name?: string;
  nickname?: string;
  uuid?: string;
}

interface BitbucketParticipant {
  user?: BitbucketUser;
  approved?: boolean;
  role?: string;
  state?: string;
}

interface BitbucketPullRequest {
  id: number;
  title?: string;
  description?: string;
  state?: string;
  author?: BitbucketUser;
  source?: {
    branch?: { name?: string };
    repository?: { name?: string; full_name?: string };
  };
  destination?: {
    branch?: { name?: string };
  };
  reviewers?: BitbucketUser[];
  participants?: BitbucketParticipant[];
  created_on?: string;
  updated_on?: string;
  links?: { html?: { href?: string } };
}

interface BitbucketPipeline {
  uuid?: string;
  build_number?: number;
  state?: {
    name?: string;
    result?: { name?: string };
  };
  target?: {
    ref_name?: string;
    commit?: { hash?: string };
  };
  created_on?: string;
  completed_on?: string;
  links?: { html?: { href?: string } };
  trigger?: { name?: string };
}

interface BitbucketRepository {
  slug?: string;
  name?: string;
  full_name?: string;
}

const API_BASE = 'https://api.bitbucket.org/2.0';

export interface BitbucketConfig {
  workspace: string;
  repositories: string[];
  email: string;
  token: string;
}

function getStatus(
  connectionStatus: IntegrationStatus['connectionStatus'],
  permissionStatus: IntegrationStatus['permissionStatus'],
  lastError: string | null,
  coverage = 0
): IntegrationStatus {
  return {
    platform: 'bitbucket',
    label: 'Bitbucket Cloud',
    connectionStatus,
    permissionStatus,
    lastSuccessfulSync:
      connectionStatus === 'connected' || connectionStatus === 'partial'
        ? new Date().toISOString()
        : null,
    lastError,
    dataCoverage: coverage,
    freshnessMinutes: connectionStatus === 'connected' ? 0 : null,
    sourceMechanism: 'Bitbucket Cloud REST API 2.0',
  };
}

function getAuthHeader(email: string, token: string): string {
  const credentials = Buffer.from(`${email}:${token}`).toString('base64');
  return `Basic ${credentials}`;
}

async function bitbucketRequest<T>(
  url: string,
  authorization: string
): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authorization,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    // Keep diagnostics actionable without exposing credentials or response headers.
    const endpoint = new URL(url).pathname;
    if (response.status === 401) {
      throw new Error(
        `Bitbucket authentication failed (HTTP 401) for ${endpoint}. ` +
        'Use the Atlassian account email and a valid, unexpired Bitbucket API token.'
      );
    }

    if (response.status === 403) {
      let requiredScope = 'the endpoint-specific Bitbucket API token scope';
      if (/\/repositories\/[^/]+\/[^/]+\/?$/.test(endpoint)) {
        requiredScope = 'read:repository:bitbucket';
      } else if (endpoint.includes('/pullrequests')) {
        requiredScope = 'read:pullrequest:bitbucket';
      } else if (endpoint.includes('/pipelines')) {
        requiredScope = 'read:pipeline:bitbucket';
      }
      throw new Error(
        `Bitbucket denied access (HTTP 403) for ${endpoint}. ` +
        `Check that the API token has ${requiredScope}, that its workspace restriction ` +
        'includes this workspace, and that the token owner can access this repository.'
      );
    }

    if (response.status === 404) {
      throw new Error(
        `Bitbucket resource not found (HTTP 404) for ${endpoint}. ` +
        'Verify the workspace and each repository name in ShipShield Settings.'
      );
    }

    throw new Error(`Bitbucket API request failed with HTTP ${response.status} for ${endpoint}.`);
  }

  return (await response.json()) as T;
}

async function fetchAllPages<T>(
  initialUrl: string,
  authorization: string
): Promise<T[]> {
  const results: T[] = [];
  let nextUrl: string | undefined = initialUrl;
  let pageCount = 0;

  while (nextUrl && pageCount < 10) {
    const page: BitbucketPage<T> = await bitbucketRequest<BitbucketPage<T>>(
      nextUrl,
      authorization
    );

    results.push(...(page.values ?? []));
    nextUrl = page.next;
    pageCount += 1;
  }

  return results;
}

function extractIssueKeys(value: string): string[] {
  // Branch names are often lower case (feature/nova-12).
  const matches = value.match(/\b[A-Z][A-Z0-9]+-\d+\b/gi) ?? [];
  return [...new Set(matches.map((key) => key.toUpperCase()))];
}

/**
 * The pull request list endpoint omits reviewers and participants,
 * so each open pull request has to be read individually.
 */
async function fetchPullRequestDetails(
  repositoryUrl: string,
  pullRequests: BitbucketPullRequest[],
  authorization: string
): Promise<BitbucketPullRequest[]> {
  const detailed: BitbucketPullRequest[] = [];

  for (let start = 0; start < pullRequests.length; start += 5) {
    const batch = pullRequests.slice(start, start + 5);
    detailed.push(
      ...(await Promise.all(
        batch.map((pr) =>
          bitbucketRequest<BitbucketPullRequest>(
            `${repositoryUrl}/pullrequests/${pr.id}`,
            authorization
          )
        )
      ))
    );
  }

  return detailed;
}

/**
 * Reduces newest-first run history to the latest finished run per branch,
 * so failures that were later fixed are not reported.
 */
function latestRunPerBranch(
  runs: NormalizedPipelineRun[]
): NormalizedPipelineRun[] {
  const byBranch = new Map<string, NormalizedPipelineRun[]>();
  for (const run of runs) {
    const history = byBranch.get(run.branch) ?? [];
    history.push(run);
    byBranch.set(run.branch, history);
  }

  return [...byBranch.values()].map((history) => {
    const finished = history.filter((run) => run.state !== 'IN_PROGRESS');
    const latest = finished[0] ?? history[0];
    let failures = 0;
    while (finished[failures]?.state === 'FAILED') failures += 1;
    return { ...latest, repeatedFailureCount: failures };
  });
}

function calculateAgeHours(date?: string): number {
  if (!date) return 0;

  const timestamp = Date.parse(date);
  if (Number.isNaN(timestamp)) return 0;

  return Math.max(0, Math.round((Date.now() - timestamp) / 3600000));
}

function normalizePullRequest(
  pr: BitbucketPullRequest,
  repository: string,
  requiredApprovals: number
): NormalizedPullRequest {
  const participants = pr.participants ?? [];
  const reviewers = pr.reviewers ?? [];

  const normalizedReviewers = participants
    .filter((participant) => participant.role === 'REVIEWER')
    .map((participant) => ({
      name:
        participant.user?.display_name ??
        participant.user?.nickname ??
        'Unknown reviewer',
      approved: Boolean(participant.approved),
    }));

  const reviewerNames = new Set(
    normalizedReviewers.map((reviewer) => reviewer.name)
  );

  for (const reviewer of reviewers) {
    const name =
      reviewer.display_name ?? reviewer.nickname ?? 'Unknown reviewer';

    if (!reviewerNames.has(name)) {
      normalizedReviewers.push({
        name,
        approved: false,
      });
    }
  }

  const approvalCount = normalizedReviewers.filter(
    (reviewer) => reviewer.approved
  ).length;

  const state =
    pr.state === 'MERGED'
      ? 'MERGED'
      : pr.state === 'DECLINED'
        ? 'DECLINED'
        : 'OPEN';

  const updatedAt = pr.updated_on ?? pr.created_on ?? new Date().toISOString();

  const linkedIssueKeys = extractIssueKeys(
    `${pr.title ?? ''} ${pr.description ?? ''} ${pr.source?.branch?.name ?? ''}`
  );

  return {
    id: String(pr.id),
    title: pr.title ?? `Pull request #${pr.id}`,
    repository,
    sourceBranch: pr.source?.branch?.name ?? 'unknown',
    targetBranch: pr.destination?.branch?.name ?? 'unknown',
    state,
    author:
      pr.author?.display_name ?? pr.author?.nickname ?? 'Unknown author',
    reviewers: normalizedReviewers,
    approvalCount,
    requiredApprovals,
    reviewDataAvailable: participants.length > 0 || reviewers.length > 0,
    linkedIssueKeys,
    updatedAt,
    ageHours: calculateAgeHours(pr.created_on),
    url: pr.links?.html?.href,
  };
}

function normalizePipeline(
  pipeline: BitbucketPipeline,
  repository: string
): NormalizedPipelineRun {
  const stateName = pipeline.state?.result?.name ??
    pipeline.state?.name ??
    '';

  let state: NormalizedPipelineRun['state'] = 'IN_PROGRESS';

  if (stateName.toUpperCase() === 'SUCCESSFUL') {
    state = 'SUCCESSFUL';
  } else if (stateName.toUpperCase() === 'FAILED' ||
             stateName.toUpperCase() === 'ERROR') {
    state = 'FAILED';
  } else if (
    stateName.toUpperCase() === 'STOPPED' ||
    stateName.toUpperCase() === 'HALTED'
  ) {
    state = 'STOPPED';
  }

  const finishedAt =
    pipeline.completed_on ?? pipeline.created_on ?? new Date().toISOString();

  return {
    id: pipeline.uuid ?? String(pipeline.build_number ?? 'unknown'),
    name: `Pipeline #${pipeline.build_number ?? 'unknown'}`,
    repository,
    branch: pipeline.target?.ref_name ?? 'unknown',
    commitHash: pipeline.target?.commit?.hash,
    state,
    stage: pipeline.trigger?.name,
    failureSummary: state === 'FAILED' ? 'Bitbucket pipeline failed.' : undefined,
    repeatedFailureCount: 0,
    finishedAt,
    url: pipeline.links?.html?.href,
  };
}

/**
 * Reads pull requests and pipelines using the connection saved for this
 * installation (see storage/bitbucketConfigStore.ts). Credentials are never
 * read from global environment variables, so one developer's token cannot be
 * shared with every site that installs the app.
 */
export async function fetchBitbucketCloud(
  issues: NormalizedJiraIssue[],
  requiredApprovals = 2,
  config: BitbucketConfig | null = null
): Promise<BitbucketFetchResult> {
  if (
    !config ||
    !config.workspace ||
    !config.email ||
    !config.token ||
    config.repositories.length === 0
  ) {
    return {
      pullRequests: [],
      pipelines: [],
      status: getStatus(
        'disconnected',
        'not_configured',
        'Bitbucket is optional and not connected. Open Settings > Bitbucket Cloud connection to add a workspace, repositories, and a read-only API token.'
      ),
    };
  }

  const authorization = getAuthHeader(config.email, config.token);

  try {
    const allPullRequests: NormalizedPullRequest[] = [];
    const allPipelines: NormalizedPipelineRun[] = [];

    for (const repository of config.repositories) {
      const encodedWorkspace = encodeURIComponent(config.workspace);
      const encodedRepository = encodeURIComponent(repository);

      const repositoryUrl =
        `${API_BASE}/repositories/${encodedWorkspace}/${encodedRepository}`;

      await bitbucketRequest<BitbucketRepository>(
        repositoryUrl,
        authorization
      );

      const [pullRequests, pipelinePage] = await Promise.all([
        fetchAllPages<BitbucketPullRequest>(
          `${repositoryUrl}/pullrequests?state=OPEN&pagelen=50`,
          authorization
        ),
        // Only recent history is needed to judge the current state of each branch.
        bitbucketRequest<BitbucketPage<BitbucketPipeline>>(
          `${repositoryUrl}/pipelines?sort=-created_on&pagelen=100`,
          authorization
        ),
      ]);

      const detailedPullRequests = await fetchPullRequestDetails(
        repositoryUrl,
        pullRequests,
        authorization
      );

      allPullRequests.push(
        ...detailedPullRequests.map((pr) =>
          normalizePullRequest(
            pr,
            repository,
            requiredApprovals
          )
        )
      );

      allPipelines.push(
        ...latestRunPerBranch(
          (pipelinePage.values ?? []).map((pipeline) =>
            normalizePipeline(pipeline, repository)
          )
        )
      );
    }

    const knownIssueKeys = new Set(issues.map((issue) => issue.key));

    const linkedPullRequests = allPullRequests.filter((pr) =>
      pr.linkedIssueKeys.some((key) => knownIssueKeys.has(key))
    );

    return {
      pullRequests: linkedPullRequests,
      pipelines: allPipelines,
      // Coverage measures how much of the source was read. It must not depend on
      // how many issues have open pull requests, or pipeline risks get ignored.
      status: getStatus('connected', 'granted', null, 100),
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown Bitbucket error';

    const denied = message.includes('denied access');
    const authenticationFailed = message.includes('authentication failed');

    return {
      pullRequests: [],
      pipelines: [],
      status: getStatus(
        denied || authenticationFailed ? 'permission_denied' : 'error',
        denied || authenticationFailed ? 'denied' : 'not_configured',
        message
      ),
    };
  }
}

/**
 * Legacy compatibility function.
 * New code should call fetchBitbucketCloud instead.
 */
export async function fetchBitbucketViaJiraDevInfo(
  _issues: NormalizedJiraIssue[],
  _requiredApprovals = 2
): Promise<BitbucketFetchResult> {
  return {
    pullRequests: [],
    pipelines: [],
    status: getStatus(
      'unsupported',
      'not_configured',
      'The legacy Jira Dev-Status integration is disabled. Use direct Bitbucket Cloud integration.'
    ),
  };
}
