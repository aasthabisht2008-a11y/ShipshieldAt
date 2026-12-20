import type { RiskCategory, ShipShieldSettings } from '../types/release';

export interface CategoryWeightConfig {
  category: RiskCategory;
  label: string;
  shortLabel: string;
  maxPoints: number;
  description: string;
}

export const RISK_CATEGORY_WEIGHTS: Record<RiskCategory, CategoryWeightConfig> = {
  critical_bugs: {
    category: 'critical_bugs',
    label: 'Critical Unresolved Bugs',
    shortLabel: 'Critical Bugs',
    maxPoints: 25,
    description: 'Unresolved Blocker or Highest/Critical priority bugs targeting the release.',
  },
  high_bugs: {
    category: 'high_bugs',
    label: 'High-Priority Unresolved Bugs',
    shortLabel: 'High Bugs',
    maxPoints: 15,
    description: 'Unresolved High-priority defects still open against the fix version.',
  },
  blocked_dependencies: {
    category: 'blocked_dependencies',
    label: 'Blocked Dependencies',
    shortLabel: 'Blocked Deps',
    maxPoints: 15,
    description: 'Release issues blocked by unresolved upstream dependencies or circular chains.',
  },
  risky_pull_requests: {
    category: 'risky_pull_requests',
    label: 'Risky Pull Requests',
    shortLabel: 'Risky PRs',
    maxPoints: 15,
    description: 'Open, stale, or unmerged pull requests tied to release issues or release branches.',
  },
  failed_pipelines: {
    category: 'failed_pipelines',
    label: 'Failed Pipelines',
    shortLabel: 'Failed Builds',
    maxPoints: 15,
    description: 'Failed CI builds or deployment runs on release branches or commits.',
  },
  missing_reviews: {
    category: 'missing_reviews',
    label: 'Missing Review Evidence',
    shortLabel: 'Missing Reviews',
    maxPoints: 10,
    description: 'Verified pull requests lacking required reviewer approvals.',
  },
  documentation_inconsistencies: {
    category: 'documentation_inconsistencies',
    label: 'Documentation Inconsistencies',
    shortLabel: 'Docs Gaps',
    maxPoints: 5,
    description: 'Missing, stale, or version-mismatched Confluence release documentation.',
  },
};

export const RISK_CATEGORIES_ORDER: RiskCategory[] = [
  'critical_bugs',
  'high_bugs',
  'blocked_dependencies',
  'risky_pull_requests',
  'failed_pipelines',
  'missing_reviews',
  'documentation_inconsistencies',
];

export const TOTAL_MAX_RISK_SCORE = 100;

export const DECISION_THRESHOLDS = {
  GO_MIN: 80,
  INVESTIGATE_MIN: 60,
} as const;

export const DEFAULT_SETTINGS: ShipShieldSettings = {
  dataMode: 'demo',
  requireRemediationConfirmation: true,
  staleAssessmentThresholdMinutes: 60,
  staleDocThresholdDays: 14,
  requiredPrApprovals: 2,
  defaultTargetBranch: 'release/',
  enableBitbucketDevInfo: true,
  enableConfluenceChecks: true,
};
