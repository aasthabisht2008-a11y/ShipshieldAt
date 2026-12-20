
import { describe, expect, it } from 'vitest';
import { validateForgeManifest } from '../../scripts/validate-manifest';
import { executeConfirmedRemediation } from '../../src/backend/actions/remediationService';
import { fetchBitbucketViaJiraDevInfo } from '../../src/backend/integrations/bitbucket/bitbucketClient';
import { answerReleaseQuestion } from '../../src/backend/engine/analyst';
import { generateRemediationPlan } from '../../src/backend/engine/fix-planner';
import {
  classifyConfluenceDocType,
  normalizeDevInfoPullRequests,
  normalizeJiraIssues,
} from '../../src/backend/engine/normalization';
import { evaluateReleaseRisk } from '../../src/backend/engine/risk-engine';
import { DEMO_HISTORY_SEED, DEMO_RELEASE_INPUTS } from '../../src/shared/fixtures/novaDemoData';

describe('Normalization, Analyst, Remediation, and Forge Manifest', () => {
  it('reports Bitbucket DevInfo as unsupported without attempting a Jira API request', async () => {
    const result = await fetchBitbucketViaJiraDevInfo([]);

    expect(result.pullRequests).toEqual([]);
    expect(result.pipelines).toEqual([]);
    expect(result.status.connectionStatus).toBe('unsupported');
    expect(result.status.permissionStatus).toBe('not_configured');
    expect(result.status.lastError).toContain('disabled');
  });

  it('normalizes raw Jira REST v3 issues including issue links and URLs', () => {
    const normalized = normalizeJiraIssues(
      [
        {
          id: '501',
          key: 'NOVA-501',
          fields: {
            summary: 'Memory leak in worker',
            issuetype: { name: 'Bug' },
            priority: { name: 'Highest' },
            status: { name: 'In Progress', statusCategory: { name: 'In Progress' } },
            resolution: null,
            labels: ['blocker'],
            fixVersions: [{ id: '1', name: 'NOVA 2.5.0' }],
            issuelinks: [
              {
                type: { name: 'Blocks' },
                inwardIssue: {
                  key: 'NOVA-500',
                  fields: {
                    summary: 'Upstream task',
                    status: { name: 'Open', statusCategory: { name: 'To Do' } },
                    resolution: null,
                  },
                },
              },
            ],
          },
        },
      ],
      'https://example.atlassian.net'
    );

    expect(normalized).toHaveLength(1);
    expect(normalized[0].resolved).toBe(false);
    expect(normalized[0].url).toBe('https://example.atlassian.net/browse/NOVA-501');
    expect(normalized[0].links[0].linkedIssueKey).toBe('NOVA-500');
  });

  it('merges linked issue keys when normalizing duplicate DevInfo PR records', () => {
    const prs = normalizeDevInfoPullRequests([
      {
        id: 'PR-10',
        name: 'fix: retry',
        status: 'OPEN',
        linkedIssueKey: 'NOVA-10',
        reviewers: [{ name: 'A', approved: true }],
      },
      {
        id: 'PR-10',
        name: 'fix: retry',
        status: 'OPEN',
        linkedIssueKey: 'NOVA-11',
        reviewers: [{ name: 'A', approved: true }],
      },
    ]);

    expect(prs).toHaveLength(1);
    expect(prs[0].linkedIssueKeys).toEqual(['NOVA-10', 'NOVA-11']);
    expect(prs[0].approvalCount).toBe(1);
  });

  it('classifies Confluence documentation titles conservatively', () => {
    expect(classifyConfluenceDocType('NOVA 2.5.0 Release Notes')).toBe('release_notes');
    expect(classifyConfluenceDocType('NOVA 2.5.0 QA Regression Plan')).toBe('test_plan');
    expect(classifyConfluenceDocType('Known Issues & Errata')).toBe('known_issues');
    expect(classifyConfluenceDocType('Production Deployment Runbook')).toBe('deployment_checklist');
  });

  it('enforces explicit confirmation before writing Jira remediation issues', async () => {
    const preview = await executeConfirmedRemediation({
      actionId: 'rem-1',
      confirmed: false,
      draft: {
        projectKey: 'NOVA',
        summary: '[ShipShield] Fix NOVA-412',
        description: 'Evidence details',
        issueType: 'Bug',
        priority: 'Highest',
        labels: ['shipshield-remediation'],
      },
    });

    expect(preview.status).toBe('PREVIEW_REQUIRED');
    expect(preview.createdJiraKey).toBeUndefined();
  });

  it('generates prioritized fix plans and grounded 6-part analyst answers', () => {
    const assessment = evaluateReleaseRisk(DEMO_RELEASE_INPUTS['25000']);
    const plan = generateRemediationPlan(assessment);
    expect(plan.length).toBe(assessment.risks.length);
    expect(plan[0].rank).toBe(1);
    expect(plan[0].severity).toBe('critical');

    const analyst = answerReleaseQuestion({
      question: 'Can we ship NOVA 2.5.0?',
      assessment,
      previousAssessment: DEMO_HISTORY_SEED[1],
    });
    expect(analyst.releaseDecision.decision).toBe('HOLD');
    expect(analyst.supportingEvidence.length).toBeGreaterThan(0);
    expect(analyst.executiveSummary).toContain('NOVA 2.5.0');
  });

  it('validates manifest.yml structural integrity and Forge scope rules', () => {
    const validation = validateForgeManifest();
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);
  });
});
