import { describe, expect, it } from 'vitest';
import { deduplicateFindings } from '../../src/backend/engine/evidence';
import { evaluateReleaseRisk } from '../../src/backend/engine/risk-engine';
import { RISK_CATEGORY_WEIGHTS } from '../../src/shared/constants/scoring';
import { DEMO_RELEASE_INPUTS } from '../../src/shared/fixtures/novaDemoData';
import type {
  IntegrationStatus,
  NormalizedReleaseInput,
  RiskFinding,
} from '../../src/shared/types/release';

function makeConnectedIntegrations(): IntegrationStatus[] {
  return [
    {
      platform: 'jira',
      label: 'Jira Software Cloud',
      connectionStatus: 'connected',
      permissionStatus: 'granted',
      lastSuccessfulSync: '2026-12-14T08:00:00Z',
      lastError: null,
      dataCoverage: 100,
      freshnessMinutes: 5,
      sourceMechanism: 'test',
    },
    {
      platform: 'bitbucket',
      label: 'Bitbucket Cloud',
      connectionStatus: 'connected',
      permissionStatus: 'granted',
      lastSuccessfulSync: '2026-12-14T08:00:00Z',
      lastError: null,
      dataCoverage: 100,
      freshnessMinutes: 5,
      sourceMechanism: 'test',
    },
    {
      platform: 'confluence',
      label: 'Confluence Cloud',
      connectionStatus: 'connected',
      permissionStatus: 'granted',
      lastSuccessfulSync: '2026-12-14T08:00:00Z',
      lastError: null,
      dataCoverage: 100,
      freshnessMinutes: 5,
      sourceMechanism: 'test',
    },
  ];
}

function makeBaselineInput(): NormalizedReleaseInput {
  return {
    projectKey: 'TEST',
    projectName: 'Test Platform',
    versionId: '100',
    versionName: 'TEST 1.0.0',
    released: false,
    isDemoData: false,
    expectedDocTypes: ['release_notes', 'test_plan'],
    integrations: makeConnectedIntegrations(),
    issues: [
      {
        id: '1',
        key: 'TEST-1',
        summary: 'Completed feature',
        issueType: 'Story',
        priority: 'Medium',
        status: 'Done',
        statusCategory: 'Done',
        resolved: true,
        labels: [],
        fixVersions: ['TEST 1.0.0'],
        updatedAt: '2026-12-14T08:00:00Z',
        links: [],
      },
    ],
    pullRequests: [],
    pipelines: [],
    confluenceDocs: [
      {
        id: 'd1',
        title: 'TEST 1.0.0 Release Notes',
        spaceKey: 'ENG',
        docType: 'release_notes',
        versionMentioned: 'TEST 1.0.0',
        mentionedIssueKeys: ['TEST-1'],
        lastUpdatedAt: '2026-12-14T07:00:00Z',
        daysSinceUpdated: 0,
      },
      {
        id: 'd2',
        title: 'TEST 1.0.0 QA Test Plan',
        spaceKey: 'QA',
        docType: 'test_plan',
        versionMentioned: 'TEST 1.0.0',
        mentionedIssueKeys: ['TEST-1'],
        lastUpdatedAt: '2026-12-14T07:00:00Z',
        daysSinceUpdated: 0,
      },
    ],
  };
}

describe('ShipShield Deterministic Risk Engine', () => {
  it('evaluates a clean zero-risk release as GO with 100 readiness', () => {
    const result = evaluateReleaseRisk(makeBaselineInput());
    expect(result.readinessScore).toBe(100);
    expect(result.riskScore).toBe(0);
    expect(result.decision).toBe('GO');
    expect(result.risks).toHaveLength(0);
    expect(result.criticalBlockerOverride).toBe(false);
  });

  it('is strictly deterministic across repeated invocations', () => {
    const input = DEMO_RELEASE_INPUTS['25000'];
    const first = evaluateReleaseRisk(input, '2026-12-14T08:35:00Z');
    const second = evaluateReleaseRisk(input, '2026-12-14T08:35:00Z');
    expect(first).toEqual(second);
  });

  it('forces HOLD via critical blocker override even when readiness score would be >= 80', () => {
    const input = makeBaselineInput();
    input.issues.push({
      id: '2',
      key: 'TEST-2',
      summary: 'Auth bypass on token check',
      issueType: 'Bug',
      priority: 'Highest',
      status: 'Open',
      statusCategory: 'To Do',
      resolved: false,
      labels: ['blocker'],
      fixVersions: ['TEST 1.0.0'],
      updatedAt: '2026-12-14T08:00:00Z',
      links: [],
    });

    const result = evaluateReleaseRisk(input);
    expect(result.readinessScore).toBe(82);
    expect(result.criticalBlockerOverride).toBe(true);
    expect(result.decision).toBe('HOLD');
  });

  it('detects high-priority bugs and blocked dependencies including circular chains', () => {
    const input = makeBaselineInput();
    input.issues.push(
      {
        id: '3',
        key: 'TEST-3',
        summary: 'High priority UI freeze',
        issueType: 'Bug',
        priority: 'High',
        status: 'Open',
        statusCategory: 'To Do',
        resolved: false,
        labels: [],
        fixVersions: ['TEST 1.0.0'],
        updatedAt: '2026-12-14T08:00:00Z',
        links: [],
      },
      {
        id: '4',
        key: 'TEST-4',
        summary: 'Blocked story A',
        issueType: 'Story',
        priority: 'High',
        status: 'In Progress',
        statusCategory: 'In Progress',
        resolved: false,
        labels: [],
        fixVersions: ['TEST 1.0.0'],
        updatedAt: '2026-12-14T08:00:00Z',
        links: [
          {
            type: 'Blocks',
            direction: 'inward',
            linkedIssueKey: 'TEST-5',
            linkedIssueStatus: 'Open',
            linkedIssueResolved: false,
          },
        ],
      },
      {
        id: '5',
        key: 'TEST-5',
        summary: 'Circular story B',
        issueType: 'Story',
        priority: 'Medium',
        status: 'Open',
        statusCategory: 'To Do',
        resolved: false,
        labels: [],
        fixVersions: ['TEST 1.0.0'],
        updatedAt: '2026-12-14T08:00:00Z',
        links: [
          {
            type: 'Blocks',
            direction: 'inward',
            linkedIssueKey: 'TEST-4',
            linkedIssueStatus: 'In Progress',
            linkedIssueResolved: false,
          },
        ],
      }
    );

    const result = evaluateReleaseRisk(input);
    expect(result.risks.some((r) => r.category === 'high_bugs' && r.sourceId === 'TEST-3')).toBe(true);
    expect(
      result.risks.some((r) => r.category === 'blocked_dependencies' && r.sourceId === 'TEST-4')
    ).toBe(true);
    expect(result.risks.some((r) => r.id.includes('cycle:'))).toBe(true);
  });

  it('caps every category strictly at its configured maximum weight', () => {
    const input = makeBaselineInput();
    for (let i = 1; i <= 6; i += 1) {
      input.issues.push({
        id: `c-${i}`,
        key: `TEST-C${i}`,
        summary: `Critical bug ${i}`,
        issueType: 'Bug',
        priority: 'Highest',
        status: 'Open',
        statusCategory: 'To Do',
        resolved: false,
        labels: ['blocker'],
        fixVersions: ['TEST 1.0.0'],
        updatedAt: '2026-12-14T08:00:00Z',
        links: [],
      });
    }

    const result = evaluateReleaseRisk(input);
    const critCat = result.categoryBreakdown.find((c) => c.category === 'critical_bugs');
    expect(critCat?.rawPoints).toBeGreaterThan(RISK_CATEGORY_WEIGHTS.critical_bugs.maxPoints);
    expect(critCat?.cappedPoints).toBe(RISK_CATEGORY_WEIGHTS.critical_bugs.maxPoints);
    expect(result.riskScore).toBe(25);
  });

  it('does not fabricate missing review risks when reviewDataAvailable is false', () => {
    const input = makeBaselineInput();
    input.pullRequests.push({
      id: 'PR-50',
      title: 'chore: update deps',
      repository: 'core',
      sourceBranch: 'chore/deps',
      targetBranch: 'release/1.0.0',
      state: 'OPEN',
      author: 'Alex',
      reviewers: [],
      approvalCount: 0,
      requiredApprovals: 2,
      reviewDataAvailable: false,
      linkedIssueKeys: ['TEST-1'],
      updatedAt: '2026-12-14T05:00:00Z',
      ageHours: 5,
    });

    const result = evaluateReleaseRisk(input);
    expect(result.risks.some((r) => r.category === 'risky_pull_requests')).toBe(true);
    expect(result.risks.some((r) => r.category === 'missing_reviews')).toBe(false);
  });

  it('flags failed pipelines, missing reviews, and documentation inconsistencies', () => {
    const nova250 = evaluateReleaseRisk(DEMO_RELEASE_INPUTS['25000']);
    expect(nova250.decision).toBe('HOLD');
    expect(nova250.criticalBlockerOverride).toBe(true);
    expect(nova250.risks.some((r) => r.category === 'failed_pipelines')).toBe(true);
    expect(nova250.risks.some((r) => r.category === 'missing_reviews')).toBe(true);
    expect(nova250.risks.some((r) => r.category === 'documentation_inconsistencies')).toBe(true);
    expect(nova250.readinessScore).toBeLessThan(60);
  });

  it('returns INCOMPLETE and null scores when Jira integration is disconnected or denied', () => {
    const input = makeBaselineInput();
    input.integrations[0] = {
      ...input.integrations[0],
      connectionStatus: 'permission_denied',
      permissionStatus: 'denied',
      dataCoverage: 0,
      lastError: '403 Forbidden',
    };

    const result = evaluateReleaseRisk(input);
    expect(result.decision).toBe('INCOMPLETE');
    expect(result.readinessScore).toBeNull();
    expect(result.riskScore).toBeNull();
    expect(result.assessmentConfidence).toBeNull();
    expect(result.missingData.length).toBeGreaterThan(0);
  });

  it('separates readiness from confidence when Confluence/Bitbucket are partial or denied', () => {
    const partial = evaluateReleaseRisk(DEMO_RELEASE_INPUTS['25010']);
    expect(partial.integrationCoverage).toBeLessThan(75);
    expect(partial.assessmentConfidence).not.toBeNull();
    expect(partial.assessmentConfidence!).toBeLessThan(70);
    expect(partial.missingData.length).toBeGreaterThanOrEqual(2);
  });

  it('deduplicates identical category + sourcePlatform + sourceId findings', () => {
    const dupA: RiskFinding = {
      id: 'a',
      category: 'critical_bugs',
      severity: 'high',
      title: 'Dup A',
      explanation: 'A',
      sourcePlatform: 'jira',
      sourceId: 'NOVA-1',
      detectedAt: '2026-12-14T00:00:00Z',
      confidence: 80,
      contribution: 10,
      recommendation: 'Fix',
      evidenceType: 'verified',
      evidenceDetails: ['Detail 1'],
    };
    const dupB: RiskFinding = {
      ...dupA,
      id: 'b',
      severity: 'critical',
      confidence: 95,
      contribution: 18,
      evidenceDetails: ['Detail 2'],
    };

    const deduped = deduplicateFindings([dupA, dupB]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].severity).toBe('critical');
    expect(deduped[0].evidenceDetails).toContain('Detail 1');
    expect(deduped[0].evidenceDetails).toContain('Detail 2');
  });
});
