import type {
  NormalizedConfluenceDoc,
  NormalizedIssueLink,
  NormalizedJiraIssue,
  NormalizedPipelineRun,
  NormalizedPullRequest,
} from '../../shared/types/release';

export interface RawJiraIssue {
  id?: string;
  key?: string;
  self?: string;
  fields?: {
    summary?: string;
    issuetype?: { name?: string };
    priority?: { name?: string };
    status?: { name?: string; statusCategory?: { name?: string } };
    resolution?: { name?: string } | null;
    resolutiondate?: string | null;
    assignee?: { displayName?: string } | null;
    labels?: string[];
    fixVersions?: Array<{ id?: string; name?: string }>;
    duedate?: string | null;
    updated?: string;
    issuelinks?: Array<{
      type?: { name?: string; inward?: string; outward?: string };
      inwardIssue?: {
        key?: string;
        fields?: {
          summary?: string;
          status?: { name?: string; statusCategory?: { name?: string } };
          resolution?: { name?: string } | null;
        };
      };
      outwardIssue?: {
        key?: string;
        fields?: {
          summary?: string;
          status?: { name?: string; statusCategory?: { name?: string } };
          resolution?: { name?: string } | null;
        };
      };
    }>;
  };
}

export function normalizeStatusCategory(raw?: string): 'To Do' | 'In Progress' | 'Done' {
  const value = (raw ?? '').toLowerCase();
  if (value === 'done' || value === 'complete') return 'Done';
  if (value === 'in progress' || value === 'indeterminate') return 'In Progress';
  return 'To Do';
}

export function normalizeJiraIssues(
  rawIssues: RawJiraIssue[],
  siteBaseUrl?: string
): NormalizedJiraIssue[] {
  const normalized: NormalizedJiraIssue[] = [];

  for (const issue of rawIssues) {
    if (!issue?.key || !issue?.fields) continue;

    const statusCategory = normalizeStatusCategory(issue.fields.status?.statusCategory?.name);
    const resolved = Boolean(issue.fields.resolution?.name) || statusCategory === 'Done';
    const links: NormalizedIssueLink[] = [];

    for (const rawLink of issue.fields.issuelinks ?? []) {
      const linkType = rawLink.type?.name ?? 'Relates';
      if (rawLink.inwardIssue?.key) {
        const inwardCat = normalizeStatusCategory(rawLink.inwardIssue.fields?.status?.statusCategory?.name);
        links.push({
          type: linkType,
          direction: 'inward',
          linkedIssueKey: rawLink.inwardIssue.key,
          linkedIssueStatus: rawLink.inwardIssue.fields?.status?.name,
          linkedIssueResolved:
            Boolean(rawLink.inwardIssue.fields?.resolution?.name) || inwardCat === 'Done',
          linkedIssueSummary: rawLink.inwardIssue.fields?.summary,
        });
      }
      if (rawLink.outwardIssue?.key) {
        const outwardCat = normalizeStatusCategory(rawLink.outwardIssue.fields?.status?.statusCategory?.name);
        links.push({
          type: linkType,
          direction: 'outward',
          linkedIssueKey: rawLink.outwardIssue.key,
          linkedIssueStatus: rawLink.outwardIssue.fields?.status?.name,
          linkedIssueResolved:
            Boolean(rawLink.outwardIssue.fields?.resolution?.name) || outwardCat === 'Done',
          linkedIssueSummary: rawLink.outwardIssue.fields?.summary,
        });
      }
    }

    normalized.push({
      id: String(issue.id ?? issue.key),
      key: issue.key,
      summary: issue.fields.summary ?? 'Untitled issue',
      issueType: issue.fields.issuetype?.name ?? 'Task',
      priority: issue.fields.priority?.name ?? 'Medium',
      status: issue.fields.status?.name ?? 'Unknown',
      statusCategory,
      resolved,
      resolutionName: issue.fields.resolution?.name ?? undefined,
      assignee: issue.fields.assignee?.displayName ?? undefined,
      labels: Array.isArray(issue.fields.labels) ? issue.fields.labels : [],
      fixVersions: (issue.fields.fixVersions ?? [])
        .map((v) => v.name ?? '')
        .filter(Boolean),
      dueDate: issue.fields.duedate ?? undefined,
      updatedAt: issue.fields.updated ?? new Date().toISOString(),
      url: siteBaseUrl ? `${siteBaseUrl.replace(/\/$/, '')}/browse/${issue.key}` : undefined,
      links,
    });
  }

  return normalized;
}

export interface RawDevInfoPullRequest {
  id?: string;
  name?: string;
  url?: string;
  status?: string;
  author?: { name?: string };
  source?: { branch?: string; url?: string };
  destination?: { branch?: string };
  reviewers?: Array<{ name?: string; approved?: boolean }>;
  lastUpdate?: string;
  repositoryName?: string;
  linkedIssueKey?: string;
}

export function normalizeDevInfoPullRequests(
  rawPrs: RawDevInfoPullRequest[],
  defaultRequiredApprovals = 2,
  nowMs = Date.now()
): NormalizedPullRequest[] {
  const byId = new Map<string, NormalizedPullRequest>();

  for (const pr of rawPrs) {
    const id = String(pr.id ?? pr.name ?? '').trim();
    if (!id) continue;

    const existing = byId.get(id);
    if (existing) {
      if (pr.linkedIssueKey && !existing.linkedIssueKeys.includes(pr.linkedIssueKey)) {
        existing.linkedIssueKeys.push(pr.linkedIssueKey);
      }
      continue;
    }

    const rawState = (pr.status ?? 'OPEN').toUpperCase();
    const state: NormalizedPullRequest['state'] =
      rawState === 'MERGED' ? 'MERGED' : rawState === 'DECLINED' ? 'DECLINED' : 'OPEN';

    const reviewers = Array.isArray(pr.reviewers)
      ? pr.reviewers.map((r) => ({ name: r.name ?? 'Reviewer', approved: Boolean(r.approved) }))
      : [];
    const reviewDataAvailable = Array.isArray(pr.reviewers);
    const approvalCount = reviewers.filter((r) => r.approved).length;
    const updatedAt = pr.lastUpdate ?? new Date(nowMs).toISOString();
    const updatedMs = Date.parse(updatedAt);
    const ageHours = Number.isFinite(updatedMs)
      ? Math.max(0, Math.round((nowMs - updatedMs) / 3_600_000))
      : 0;

    byId.set(id, {
      id,
      title: pr.name ?? `Pull Request ${id}`,
      repository: pr.repositoryName ?? 'linked-repository',
      sourceBranch: pr.source?.branch ?? 'unknown',
      targetBranch: pr.destination?.branch ?? 'main',
      state,
      author: pr.author?.name ?? 'Unknown',
      reviewers,
      approvalCount,
      requiredApprovals: defaultRequiredApprovals,
      reviewDataAvailable,
      linkedIssueKeys: pr.linkedIssueKey ? [pr.linkedIssueKey] : [],
      updatedAt,
      ageHours,
      url: pr.url,
    });
  }

  return Array.from(byId.values());
}

export interface RawDevInfoBuild {
  id?: string;
  name?: string;
  state?: string;
  url?: string;
  lastUpdated?: string;
  repositoryName?: string;
  branch?: string;
  commitHash?: string;
}

export function normalizeDevInfoBuilds(rawBuilds: RawDevInfoBuild[]): NormalizedPipelineRun[] {
  const byId = new Map<string, NormalizedPipelineRun>();

  for (const build of rawBuilds) {
    const id = String(build.id ?? build.name ?? '').trim();
    if (!id || byId.has(id)) continue;

    const rawState = (build.state ?? 'SUCCESSFUL').toUpperCase();
    const state: NormalizedPipelineRun['state'] =
      rawState === 'FAILED'
        ? 'FAILED'
        : rawState === 'INPROGRESS' || rawState === 'IN_PROGRESS'
          ? 'IN_PROGRESS'
          : rawState === 'STOPPED'
            ? 'STOPPED'
            : 'SUCCESSFUL';

    byId.set(id, {
      id,
      name: build.name ?? `Build ${id}`,
      repository: build.repositoryName ?? 'linked-repository',
      branch: build.branch ?? 'unknown',
      commitHash: build.commitHash,
      state,
      repeatedFailureCount: state === 'FAILED' ? 1 : 0,
      finishedAt: build.lastUpdated ?? new Date().toISOString(),
      url: build.url,
    });
  }

  return Array.from(byId.values());
}

export function classifyConfluenceDocType(
  title: string
): NormalizedConfluenceDoc['docType'] {
  const lower = title.toLowerCase();
  if (lower.includes('release note') || lower.includes('changelog')) return 'release_notes';
  if (lower.includes('test') || lower.includes('qa') || lower.includes('regression')) {
    return 'test_plan';
  }
  if (lower.includes('known issue') || lower.includes('errata')) return 'known_issues';
  if (lower.includes('deploy') || lower.includes('runbook') || lower.includes('checklist')) {
    return 'deployment_checklist';
  }
  return 'other';
}

export function extractIssueKeysFromText(text: string, projectKey: string): string[] {
  const pattern = new RegExp(`\\b${projectKey}-\\d+\\b`, 'gi');
  const matches = text.match(pattern) ?? [];
  return Array.from(new Set(matches.map((m) => m.toUpperCase())));
}

export function extractVersionMention(text: string): string | undefined {
  const match = text.match(/\b\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?\b/);
  return match ? match[0] : undefined;
}
