import api, { route, type RequestInit as ForgeRequestInit } from '@forge/api';
import type {
  IntegrationStatus,
  NormalizedJiraIssue,
  ProjectSummary,
  ProposedJiraIssue,
  ReleaseVersion,
} from '../../../shared/types/release';
import { normalizeJiraIssues, type RawJiraIssue } from '../../engine/normalization';

export class JiraIntegrationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: 'PERMISSION_DENIED' | 'RATE_LIMITED' | 'NOT_FOUND' | 'API_ERROR'
  ) {
    super(message);
    this.name = 'JiraIntegrationError';
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestJiraWithRetry(
  path: ReturnType<typeof route>,
  init?: ForgeRequestInit,
  maxRetries = 2
) {
  let attempt = 0;
  while (true) {
    const response = await api.asUser().requestJira(path, init);
    if (response.status === 429 && attempt < maxRetries) {
      const retryAfter = Number(response.headers.get('Retry-After') ?? '1');
      const waitMs = Math.min(5000, Math.max(250, (Number.isFinite(retryAfter) ? retryAfter : 1) * 1000));
      attempt += 1;
      await sleep(waitMs);
      continue;
    }
    return response;
  }
}

function classifyJiraError(status: number, context: string): JiraIntegrationError {
  if (status === 401 || status === 403) {
    return new JiraIntegrationError(
      `Jira permission or scope error while ${context} (HTTP ${status})`,
      status,
      'PERMISSION_DENIED'
    );
  }
  if (status === 429) {
    return new JiraIntegrationError(
      `Jira rate limit exceeded while ${context} (HTTP 429)`,
      status,
      'RATE_LIMITED'
    );
  }
  if (status === 404) {
    return new JiraIntegrationError(
      `Jira resource not found while ${context} (HTTP 404)`,
      status,
      'NOT_FOUND'
    );
  }
  return new JiraIntegrationError(
    `Jira API failure while ${context} (HTTP ${status})`,
    status,
    'API_ERROR'
  );
}

export async function fetchAccessibleJiraProjects(): Promise<ProjectSummary[]> {
  const projects: ProjectSummary[] = [];
  let startAt = 0;
  const maxResults = 50;

  while (true) {
    const res = await requestJiraWithRetry(
      route`/rest/api/3/project/search?startAt=${startAt}&maxResults=${maxResults}`,
      { headers: { Accept: 'application/json' } }
    );

    if (!res.ok) {
      throw classifyJiraError(res.status, 'listing projects');
    }

    const body = (await res.json()) as {
      values?: Array<{ id?: string; key?: string; name?: string; style?: string }>;
      isLast?: boolean;
      total?: number;
    };

    for (const p of body.values ?? []) {
      if (p.id && p.key && p.name) {
        projects.push({
          id: String(p.id),
          key: p.key,
          name: p.name,
          style: p.style,
        });
      }
    }

    if (body.isLast !== false || (body.values ?? []).length < maxResults) {
      break;
    }
    startAt += maxResults;
  }

  return projects;
}

export async function fetchJiraProjectVersions(projectKey: string): Promise<ReleaseVersion[]> {
  if (!/^[A-Z0-9_]{1,32}$/i.test(projectKey)) {
    throw new JiraIntegrationError('Invalid Jira project key format', 400, 'API_ERROR');
  }

  const versions: ReleaseVersion[] = [];
  let startAt = 0;
  const maxResults = 50;

  while (true) {
    const res = await requestJiraWithRetry(
      route`/rest/api/3/project/${projectKey}/version?startAt=${startAt}&maxResults=${maxResults}&orderBy=-releaseDate`,
      { headers: { Accept: 'application/json' } }
    );

    if (!res.ok) {
      throw classifyJiraError(res.status, `fetching versions for ${projectKey}`);
    }

    const body = (await res.json()) as {
      values?: Array<{
        id?: string;
        name?: string;
        description?: string;
        released?: boolean;
        archived?: boolean;
        releaseDate?: string;
      }>;
      isLast?: boolean;
    };

    for (const v of body.values ?? []) {
      if (v.id && v.name && !v.archived) {
        versions.push({
          id: String(v.id),
          name: v.name,
          description: v.description,
          released: Boolean(v.released),
          archived: Boolean(v.archived),
          releaseDate: v.releaseDate,
          projectKey,
        });
      }
    }

    if (body.isLast !== false || (body.values ?? []).length < maxResults) {
      break;
    }
    startAt += maxResults;
  }

  return versions;
}

export interface JiraReleaseFetchResult {
  issues: NormalizedJiraIssue[];
  status: IntegrationStatus;
}

export async function fetchJiraReleaseIssues(
  projectKey: string,
  versionIdOrName: string,
  siteBaseUrl?: string
): Promise<JiraReleaseFetchResult> {
  const nowIso = new Date().toISOString();
  const safeProject = projectKey.replace(/"/g, '');
  const safeVersion = versionIdOrName.replace(/"/g, '');
  const jql = `project = "${safeProject}" AND fixVersion = "${safeVersion}" ORDER BY priority DESC, updated DESC`;

  const collected: RawJiraIssue[] = [];
  let nextPageToken: string | undefined;
  const maxPages = 10;
  let pages = 0;
  let partial = false;

  try {
    while (pages < maxPages) {
      pages += 1;
      const payload: Record<string, unknown> = {
        jql,
        maxResults: 50,
        fields: [
          'summary',
          'issuetype',
          'priority',
          'status',
          'resolution',
          'resolutiondate',
          'assignee',
          'labels',
          'fixVersions',
          'duedate',
          'updated',
          'issuelinks',
        ],
      };
      if (nextPageToken) {
        payload.nextPageToken = nextPageToken;
      }

      const res = await requestJiraWithRetry(route`/rest/api/3/search/jql`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw classifyJiraError(res.status, `querying issues for ${projectKey} (${versionIdOrName})`);
      }

      const data = (await res.json()) as {
        issues?: RawJiraIssue[];
        nextPageToken?: string | null;
      };

      collected.push(...(data.issues ?? []));
      if (!data.nextPageToken) break;
      nextPageToken = data.nextPageToken;
    }

    if (pages >= maxPages && nextPageToken) {
      partial = true;
    }

    const normalized = normalizeJiraIssues(collected, siteBaseUrl);
    return {
      issues: normalized,
      status: {
        platform: 'jira',
        label: 'Jira Software Cloud',
        connectionStatus: partial ? 'partial' : 'connected',
        permissionStatus: 'granted',
        lastSuccessfulSync: nowIso,
        lastError: partial ? 'Result set truncated at 500 issues (pagination limit).' : null,
        dataCoverage: partial ? 85 : 100,
        freshnessMinutes: 0,
        sourceMechanism: '@forge/api asUser().requestJira POST /rest/api/3/search/jql',
      },
    };
  } catch (error) {
    const err =
      error instanceof JiraIntegrationError
        ? error
        : new JiraIntegrationError('Unexpected Jira API failure', 500, 'API_ERROR');

    return {
      issues: [],
      status: {
        platform: 'jira',
        label: 'Jira Software Cloud',
        connectionStatus: err.code === 'PERMISSION_DENIED' ? 'permission_denied' : 'error',
        permissionStatus: err.code === 'PERMISSION_DENIED' ? 'denied' : 'not_configured',
        lastSuccessfulSync: null,
        lastError: err.message,
        dataCoverage: 0,
        freshnessMinutes: null,
        sourceMechanism: '@forge/api asUser().requestJira',
      },
    };
  }
}

export async function createConfirmedJiraIssue(
  draft: ProposedJiraIssue,
  siteBaseUrl?: string
): Promise<{ id: string; key: string; url?: string }> {
  if (!/^[A-Z0-9_]{1,32}$/i.test(draft.projectKey)) {
    throw new JiraIntegrationError('Invalid target Jira project key', 400, 'API_ERROR');
  }

  const adfDescription = {
    type: 'doc',
    version: 1,
    content: draft.description.split('\n').map((line) => ({
      type: 'paragraph',
      content: line ? [{ type: 'text', text: line }] : [],
    })),
  };

  const body = {
    fields: {
      project: { key: draft.projectKey },
      summary: draft.summary.slice(0, 250),
      description: adfDescription,
      issuetype: { name: draft.issueType },
      priority: { name: draft.priority },
      labels: draft.labels,
    },
  };

  const res = await requestJiraWithRetry(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw classifyJiraError(res.status, 'creating remediation issue');
  }

  const created = (await res.json()) as { id: string; key: string };

  // Optionally create a Relates issue link if a source Jira issue was provided
  if (draft.relatedIssueKey && /^[A-Z0-9_]+-\d+$/i.test(draft.relatedIssueKey)) {
    await requestJiraWithRetry(route`/rest/api/3/issueLink`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: { name: 'Relates' },
        inwardIssue: { key: created.key },
        outwardIssue: { key: draft.relatedIssueKey },
      }),
    }).catch(() => undefined);
  }

  return {
    id: created.id,
    key: created.key,
    url: siteBaseUrl ? `${siteBaseUrl.replace(/\/$/, '')}/browse/${created.key}` : undefined,
  };
}
