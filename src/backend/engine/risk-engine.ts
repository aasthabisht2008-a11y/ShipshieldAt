import { RISK_CATEGORY_WEIGHTS } from '../../shared/constants/scoring';
import type {
  NormalizedJiraIssue,
  NormalizedReleaseInput,
  ReleaseAssessment,
  ReleaseMetricsSummary,
  RiskFinding,
} from '../../shared/types/release';
import {
  collectMissingDataNotices,
  computeAssessmentConfidence,
  computeIntegrationCoverage,
  deduplicateFindings,
  isCategoryDataAvailable,
} from './evidence';
import { calculateReleaseScore } from './scoring';

function isBug(issue: NormalizedJiraIssue): boolean {
  return issue.issueType.toLowerCase() === 'bug';
}

function isCriticalPriority(issue: NormalizedJiraIssue): boolean {
  const p = issue.priority.toLowerCase();
  const hasBlockerLabel = issue.labels.some((l) =>
    ['blocker', 'critical', 'p0', 'sev1', 'release-blocker'].includes(l.toLowerCase())
  );
  return p === 'highest' || p === 'blocker' || p === 'critical' || p === 'p0' || hasBlockerLabel;
}

function isHighPriority(issue: NormalizedJiraIssue): boolean {
  const p = issue.priority.toLowerCase();
  return p === 'high' || p === 'p1' || p === 'major';
}

function detectCircularDependencies(issues: NormalizedJiraIssue[]): string[][] {
  const graph = new Map<string, string[]>();
  for (const issue of issues) {
    const blockedByKeys = issue.links
      .filter((l) => l.type.toLowerCase().includes('block') && l.direction === 'inward')
      .map((l) => l.linkedIssueKey);
    graph.set(issue.key, blockedByKeys);
  }

  const cycles: string[][] = [];
  const visited = new Set<string>();
  const stack = new Set<string>();

  function dfs(node: string, path: string[]) {
    visited.add(node);
    stack.add(node);
    for (const neighbor of graph.get(node) ?? []) {
      if (!visited.has(neighbor)) {
        dfs(neighbor, [...path, neighbor]);
      } else if (stack.has(neighbor)) {
        const idx = path.indexOf(neighbor);
        if (idx !== -1) cycles.push(path.slice(idx));
      }
    }
    stack.delete(node);
  }

  for (const key of graph.keys()) {
    if (!visited.has(key)) dfs(key, [key]);
  }
  return cycles;
}

function computeMetricsSummary(
  input: NormalizedReleaseInput,
  findings: RiskFinding[]
): ReleaseMetricsSummary {
  const statusMap = new Map<string, number>();
  const bugSeverityMap = new Map<string, number>();

  let resolvedIssues = 0;
  let openBugs = 0;
  let criticalBugs = 0;
  let highBugs = 0;

  for (const issue of input.issues) {
    statusMap.set(issue.status, (statusMap.get(issue.status) ?? 0) + 1);
    if (issue.resolved) resolvedIssues += 1;

    if (isBug(issue) && !issue.resolved) {
      openBugs += 1;
      if (isCriticalPriority(issue)) {
        criticalBugs += 1;
        bugSeverityMap.set('Critical', (bugSeverityMap.get('Critical') ?? 0) + 1);
      } else if (isHighPriority(issue)) {
        highBugs += 1;
        bugSeverityMap.set('High', (bugSeverityMap.get('High') ?? 0) + 1);
      } else {
        bugSeverityMap.set('Medium / Low', (bugSeverityMap.get('Medium / Low') ?? 0) + 1);
      }
    }
  }

  const blockedIssues = findings.filter((f) => f.category === 'blocked_dependencies').length;
  const openPullRequests = input.pullRequests.filter((pr) => pr.state === 'OPEN').length;
  const missingReviewPullRequests = findings.filter((f) => f.category === 'missing_reviews').length;
  const failedPipelines = input.pipelines.filter((p) => p.state === 'FAILED').length;
  const documentationIssues = findings.filter(
    (f) => f.category === 'documentation_inconsistencies'
  ).length;

  return {
    totalIssues: input.issues.length,
    resolvedIssues,
    openBugs,
    criticalBugs,
    highBugs,
    blockedIssues,
    totalPullRequests: input.pullRequests.length,
    openPullRequests,
    missingReviewPullRequests,
    totalPipelines: input.pipelines.length,
    failedPipelines,
    confluenceDocsFound: input.confluenceDocs.length,
    documentationIssues,
    issueStatusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({
      status,
      count,
    })),
    bugSeverityBreakdown: Array.from(bugSeverityMap.entries()).map(([severity, count]) => ({
      severity,
      count,
    })),
  };
}

/**
 * Deterministic, pure release risk evaluation engine.
 * Independent of React and Forge network APIs.
 */
export function evaluateReleaseRisk(
  input: NormalizedReleaseInput,
  nowIso = '2026-12-14T08:35:00Z'
): ReleaseAssessment {
  const rawFindings: RiskFinding[] = [];
  const jiraAvailable = isCategoryDataAvailable('critical_bugs', input.integrations);
  const bitbucketAvailable = isCategoryDataAvailable('risky_pull_requests', input.integrations);
  const confluenceAvailable = isCategoryDataAvailable(
    'documentation_inconsistencies',
    input.integrations
  );

  // 1 & 2. Critical & High unresolved bugs (Jira)
  if (jiraAvailable) {
    for (const issue of input.issues) {
      if (issue.resolved || !isBug(issue)) continue;

      if (isCriticalPriority(issue)) {
        rawFindings.push({
          id: `critical_bugs:${issue.key}`,
          category: 'critical_bugs',
          severity: 'critical',
          title: `Unresolved critical bug ${issue.key}`,
          explanation: `${issue.key} ("${issue.summary}") is an unresolved ${issue.priority}-priority Bug in status "${issue.status}" targeting ${input.versionName}.`,
          sourcePlatform: 'jira',
          sourceId: issue.key,
          sourceUrl: issue.url,
          detectedAt: nowIso,
          confidence: 98,
          contribution: 18,
          recommendation: `Resolve and verify ${issue.key} before release sign-off, or explicitly descope it from ${input.versionName}.`,
          evidenceType: 'verified',
          isCriticalBlocker: true,
          ownerHint: issue.assignee ?? 'Unassigned',
          evidenceDetails: [
            `Issue Type: ${issue.issueType}`,
            `Priority: ${issue.priority}`,
            `Status: ${issue.status}`,
            `Labels: ${issue.labels.length ? issue.labels.join(', ') : 'none'}`,
            `Fix Version: ${issue.fixVersions.join(', ') || input.versionName}`,
          ],
        });
      } else if (isHighPriority(issue)) {
        rawFindings.push({
          id: `high_bugs:${issue.key}`,
          category: 'high_bugs',
          severity: 'high',
          title: `Open high-priority bug ${issue.key}`,
          explanation: `${issue.key} ("${issue.summary}") remains in "${issue.status}" with ${issue.priority} priority.`,
          sourcePlatform: 'jira',
          sourceId: issue.key,
          sourceUrl: issue.url,
          detectedAt: nowIso,
          confidence: 96,
          contribution: 7,
          recommendation: `Complete fix and QA verification for ${issue.key}, or document as a known issue if approved.`,
          evidenceType: 'verified',
          ownerHint: issue.assignee ?? 'Unassigned',
          evidenceDetails: [
            `Priority: ${issue.priority}`,
            `Status: ${issue.status}`,
            `Assignee: ${issue.assignee ?? 'Unassigned'}`,
          ],
        });
      }
    }

    // 3. Blocked dependencies (Jira issue links)
    for (const issue of input.issues) {
      if (issue.resolved) continue;

      const unresolvedBlockers = issue.links.filter(
        (link) =>
          link.type.toLowerCase().includes('block') &&
          link.direction === 'inward' &&
          link.linkedIssueResolved === false
      );

      if (unresolvedBlockers.length > 0) {
        const blockerList = unresolvedBlockers
          .map((b) => `${b.linkedIssueKey} (${b.linkedIssueStatus ?? 'Open'})`)
          .join(', ');

        rawFindings.push({
          id: `blocked_dependencies:${issue.key}`,
          category: 'blocked_dependencies',
          severity: issue.priority.toLowerCase() === 'highest' ? 'critical' : 'high',
          title: `${issue.key} is blocked by unresolved dependencies`,
          explanation: `Issue ${issue.key} ("${issue.summary}") has ${unresolvedBlockers.length} unresolved blocking dependency link(s): ${blockerList}.`,
          sourcePlatform: 'jira',
          sourceId: issue.key,
          sourceUrl: issue.url,
          detectedAt: nowIso,
          confidence: 97,
          contribution: Math.min(
            RISK_CATEGORY_WEIGHTS.blocked_dependencies.maxPoints,
            8 + (unresolvedBlockers.length - 1) * 4
          ),
          recommendation: `Prioritize and resolve blocking issue(s) ${unresolvedBlockers.map((b) => b.linkedIssueKey).join(', ')} to unblock ${issue.key}.`,
          evidenceType: 'verified',
          ownerHint: issue.assignee ?? 'Unassigned',
          evidenceDetails: unresolvedBlockers.map(
            (b) =>
              `Blocked by ${b.linkedIssueKey} — ${b.linkedIssueSummary ?? 'Linked issue'} [${b.linkedIssueStatus ?? 'Open'}]`
          ),
        });
      }
    }

    const cycles = detectCircularDependencies(input.issues);
    for (const cycle of cycles) {
      const cycleKey = cycle.join('->');
      rawFindings.push({
        id: `blocked_dependencies:cycle:${cycleKey}`,
        category: 'blocked_dependencies',
        severity: 'high',
        title: `Circular dependency detected (${cycle.join(' → ')})`,
        explanation: `A circular blocking relationship exists across ${cycle.join(' -> ')}, preventing clean resolution ordering.`,
        sourcePlatform: 'jira',
        sourceId: cycle.join(' -> '),
        detectedAt: nowIso,
        confidence: 95,
        contribution: 7,
        recommendation: `Break the dependency cycle between ${cycle.join(' and ')} in Jira issue links.`,
        evidenceType: 'verified',
        evidenceDetails: [`Cycle path: ${cycle.join(' -> ')}`],
      });
    }
  }

  // 4, 5, 6. Pull Requests, Pipelines, and Review Evidence (Bitbucket / Jira DevInfo)
  if (bitbucketAvailable) {
    const releaseTokens = [
      input.versionName.toLowerCase(),
      input.versionName.toLowerCase().replace(/^[^0-9]*/, ''),
    ].filter(Boolean);

    for (const pr of input.pullRequests) {
      if (pr.state === 'OPEN') {
        const targetsRelease =
          releaseTokens.some((tok) => pr.targetBranch.toLowerCase().includes(tok)) ||
          pr.linkedIssueKeys.length > 0;
        const stale = pr.ageHours >= 48;
        const contribution = stale ? 7 : 5;

        rawFindings.push({
          id: `risky_pull_requests:${pr.id}`,
          category: 'risky_pull_requests',
          severity: stale ? 'high' : 'medium',
          title: `Unmerged pull request ${pr.id} (${pr.repository})`,
          explanation: `${pr.id} ("${pr.title}") targeting "${pr.targetBranch}" has been OPEN for ${pr.ageHours}h${targetsRelease ? ' and is linked to release scope' : ''}.`,
          sourcePlatform: 'bitbucket',
          sourceId: pr.id,
          sourceUrl: pr.url,
          detectedAt: nowIso,
          confidence: 93,
          contribution,
          recommendation: `Complete code review, verify CI checks, and merge or defer ${pr.id} before cutting ${input.versionName}.`,
          evidenceType: 'verified',
          ownerHint: pr.author,
          evidenceDetails: [
            `Repository: ${pr.repository}`,
            `Branches: ${pr.sourceBranch} -> ${pr.targetBranch}`,
            `Age: ${pr.ageHours} hours`,
            `Linked Jira issues: ${pr.linkedIssueKeys.join(', ') || 'none'}`,
          ],
        });
      }

      // Only flag missing reviews when reviewDataAvailable is explicitly true!
      if (
        pr.state === 'OPEN' &&
        pr.reviewDataAvailable &&
        pr.approvalCount < pr.requiredApprovals
      ) {
        const shortfall = pr.requiredApprovals - pr.approvalCount;
        rawFindings.push({
          id: `missing_reviews:${pr.id}`,
          category: 'missing_reviews',
          severity: pr.approvalCount === 0 ? 'high' : 'medium',
          title: `${pr.id} missing required code review approvals (${pr.approvalCount}/${pr.requiredApprovals})`,
          explanation: `Pull request ${pr.id} in ${pr.repository} has ${pr.approvalCount} of ${pr.requiredApprovals} required approvals.`,
          sourcePlatform: 'bitbucket',
          sourceId: pr.id,
          sourceUrl: pr.url,
          detectedAt: nowIso,
          confidence: 94,
          contribution: pr.approvalCount === 0 ? 6 : 4,
          recommendation: `Obtain ${shortfall} additional reviewer approval(s) on ${pr.id} before merge.`,
          evidenceType: 'verified',
          ownerHint: pr.reviewers.find((r) => !r.approved)?.name ?? pr.author,
          evidenceDetails: [
            `Approvals: ${pr.approvalCount}/${pr.requiredApprovals}`,
            ...pr.reviewers.map(
              (r) => `Reviewer ${r.name}: ${r.approved ? 'Approved' : 'Pending'}`
            ),
          ],
        });
      }
    }

    for (const pipeline of input.pipelines) {
      if (pipeline.state === 'FAILED') {
        const repeated = pipeline.repeatedFailureCount >= 2;
        const onReleaseBranch = pipeline.branch.toLowerCase().includes('release');
        const contribution = repeated || onReleaseBranch ? 10 : 6;

        rawFindings.push({
          id: `failed_pipelines:${pipeline.id}`,
          category: 'failed_pipelines',
          severity: repeated || onReleaseBranch ? 'critical' : 'high',
          title: `Failed pipeline ${pipeline.id} on ${pipeline.branch}`,
          explanation: `${pipeline.name} (${pipeline.repository}) failed at stage "${pipeline.stage ?? 'Build'}"${pipeline.repeatedFailureCount > 1 ? ` (${pipeline.repeatedFailureCount} consecutive failures)` : ''}. ${pipeline.failureSummary ?? ''}`.trim(),
          sourcePlatform: 'bitbucket',
          sourceId: pipeline.id,
          sourceUrl: pipeline.url,
          detectedAt: nowIso,
          confidence: 97,
          contribution,
          recommendation: `Investigate failed stage "${pipeline.stage ?? 'Build'}" in ${pipeline.id} and re-run green verification on ${pipeline.branch}.`,
          evidenceType: 'verified',
          isCriticalBlocker: onReleaseBranch && repeated,
          evidenceDetails: [
            `Pipeline: ${pipeline.name}`,
            `Branch: ${pipeline.branch}`,
            `Commit: ${pipeline.commitHash ?? 'unknown'}`,
            `Failure Count: ${pipeline.repeatedFailureCount}`,
            ...(pipeline.failureSummary ? [`Error: ${pipeline.failureSummary}`] : []),
          ],
        });
      }
    }
  }

  // 7. Documentation inconsistencies (Confluence)
  if (confluenceAvailable) {
    const expectedTypes = input.expectedDocTypes ?? [
      'release_notes',
      'test_plan',
      'known_issues',
      'deployment_checklist',
    ];
    const presentTypes = new Set(input.confluenceDocs.map((d) => d.docType));

    const missingDocTypes = expectedTypes.filter((t) => !presentTypes.has(t));
    if (missingDocTypes.length > 0) {
      const labelMap: Record<string, string> = {
        release_notes: 'Release Notes',
        test_plan: 'Test Plan',
        known_issues: 'Known Issues',
        deployment_checklist: 'Deployment Checklist',
      };
      const missingNames = missingDocTypes.map((t) => labelMap[t] ?? t).join(', ');
      rawFindings.push({
        id: `documentation_inconsistencies:missing-docs-${input.versionId}`,
        category: 'documentation_inconsistencies',
        severity: missingDocTypes.includes('release_notes') ? 'medium' : 'low',
        title: `Missing Confluence release documentation (${missingNames})`,
        explanation: `Conservative Confluence search for ${input.versionName} did not locate: ${missingNames}.`,
        sourcePlatform: 'confluence',
        sourceId: `MISSING-${input.versionId}`,
        detectedAt: nowIso,
        confidence: 78,
        contribution: Math.min(3, missingDocTypes.length),
        recommendation: `Publish or link ${missingNames} in Confluence referencing ${input.versionName}.`,
        evidenceType: 'inferred',
        evidenceDetails: [
          `Confluence docs retrieved: ${input.confluenceDocs.length}`,
          `Missing document categories: ${missingNames}`,
        ],
      });
    }

    const versionCore = input.versionName.replace(`${input.projectKey} `, '').trim();
    for (const doc of input.confluenceDocs) {
      const versionMismatch =
        Boolean(doc.versionMentioned) &&
        !doc.versionMentioned!.includes(versionCore) &&
        !input.versionName.includes(doc.versionMentioned!);
      const staleDoc = doc.daysSinceUpdated > 14 && !input.released;

      if (versionMismatch || staleDoc) {
        const reasons: string[] = [];
        if (versionMismatch) {
          reasons.push(
            `mentions version "${doc.versionMentioned}" instead of "${input.versionName}"`
          );
        }
        if (staleDoc) {
          reasons.push(`last updated ${doc.daysSinceUpdated} days ago`);
        }

        rawFindings.push({
          id: `documentation_inconsistencies:${doc.id}`,
          category: 'documentation_inconsistencies',
          severity: versionMismatch ? 'medium' : 'low',
          title: `Outdated or inconsistent doc "${doc.title}"`,
          explanation: `Confluence page ${doc.id} (${doc.spaceKey}) ${reasons.join(' and ')}.`,
          sourcePlatform: 'confluence',
          sourceId: doc.id,
          sourceUrl: doc.url,
          detectedAt: nowIso,
          confidence: versionMismatch ? 88 : 80,
          contribution: 2,
          recommendation: `Update "${doc.title}" (${doc.id}) to reflect ${input.versionName} scope and verified Jira blockers.`,
          evidenceType: versionMismatch ? 'verified' : 'inferred',
          evidenceDetails: [
            `Space: ${doc.spaceKey}`,
            `Last Updated: ${doc.lastUpdatedAt} (${doc.daysSinceUpdated}d ago)`,
            `Version Mentioned: ${doc.versionMentioned ?? 'none'}`,
            `Referenced Keys: ${doc.mentionedIssueKeys.join(', ') || 'none'}`,
          ],
        });
      }
    }
  }

  const dedupedFindings = deduplicateFindings(rawFindings);
  const scoring = calculateReleaseScore(dedupedFindings, input.integrations);
  const integrationCoverage = computeIntegrationCoverage(input.integrations);
  const assessmentConfidence = computeAssessmentConfidence(input.integrations, scoring.adjustedFindings);
  const missingData = collectMissingDataNotices(input.integrations);
  const metricsSummary = computeMetricsSummary(input, scoring.adjustedFindings);

  const stale = input.integrations.some(
    (i) => i.platform !== 'rovo' && i.freshnessMinutes !== null && i.freshnessMinutes > 60
  );

  return {
    id: `assess-${input.projectKey}-${input.versionId}-${nowIso.replace(/[^0-9]/g, '').slice(0, 14)}`,
    projectKey: input.projectKey,
    projectName: input.projectName,
    versionId: input.versionId,
    versionName: input.versionName,
    readinessScore: scoring.readinessScore,
    riskScore: scoring.riskScore,
    decision: scoring.decision,
    decisionReason: scoring.decisionReason,
    criticalBlockerOverride: scoring.criticalBlockerOverride,
    assessmentConfidence,
    integrationCoverage,
    risks: scoring.adjustedFindings,
    categoryBreakdown: scoring.categoryBreakdown,
    metricsSummary,
    integrationStatus: input.integrations,
    generatedAt: nowIso,
    stale,
    missingData,
    scoreExplanation: scoring.scoreExplanation,
    isDemoData: input.isDemoData,
  };
}
