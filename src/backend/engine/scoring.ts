import {
  DECISION_THRESHOLDS,
  RISK_CATEGORIES_ORDER,
  RISK_CATEGORY_WEIGHTS,
  TOTAL_MAX_RISK_SCORE,
} from '../../shared/constants/scoring';
import type {
  CategoryScoreBreakdown,
  IntegrationStatus,
  ReleaseDecision,
  RiskFinding,
} from '../../shared/types/release';
import { isCategoryDataAvailable } from './evidence';

export interface ScoringResult {
  categoryBreakdown: CategoryScoreBreakdown[];
  adjustedFindings: RiskFinding[];
  riskScore: number | null;
  readinessScore: number | null;
  decision: ReleaseDecision;
  decisionReason: string;
  criticalBlockerOverride: boolean;
  scoreExplanation: string[];
}

/**
 * Deterministically aggregates category risk contributions, caps each category
 * to its configured maximum (25/15/15/15/15/10/5), computes total risk & readiness,
 * and applies the Critical Blocker Override + Incomplete Evidence guardrails.
 */
export function calculateReleaseScore(
  findings: RiskFinding[],
  integrations: IntegrationStatus[]
): ScoringResult {
  const jiraAvailable = isCategoryDataAvailable('critical_bugs', integrations);

  const categoryBreakdown: CategoryScoreBreakdown[] = [];
  const adjustedFindings: RiskFinding[] = [];
  let totalRisk = 0;

  for (const category of RISK_CATEGORIES_ORDER) {
    const config = RISK_CATEGORY_WEIGHTS[category];
    const dataAvailable = isCategoryDataAvailable(category, integrations);
    const catFindings = findings.filter((f) => f.category === category);

    let rawPoints = 0;
    let remainingBudget = config.maxPoints;

    for (const finding of catFindings) {
      rawPoints += finding.contribution;
      const effectiveContribution = Math.min(finding.contribution, remainingBudget);
      remainingBudget = Math.max(0, remainingBudget - effectiveContribution);
      adjustedFindings.push({
        ...finding,
        contribution: Number(effectiveContribution.toFixed(2)),
      });
    }

    const cappedPoints = Math.min(config.maxPoints, Math.round(rawPoints));
    totalRisk += cappedPoints;

    categoryBreakdown.push({
      category,
      label: config.label,
      maxPoints: config.maxPoints,
      rawPoints: Math.round(rawPoints),
      cappedPoints,
      findingCount: catFindings.length,
      dataAvailable,
    });
  }

  // If core Jira data is unavailable, refuse to report a false healthy score.
  if (!jiraAvailable) {
    return {
      categoryBreakdown,
      adjustedFindings,
      riskScore: null,
      readinessScore: null,
      decision: 'INCOMPLETE',
      decisionReason:
        'Core Jira issue and version data could not be retrieved. Readiness score is withheld so missing data is never mistaken for zero risk.',
      criticalBlockerOverride: false,
      scoreExplanation: [
        'Jira integration unavailable or denied; deterministic scoring requires verified release issue data.',
      ],
    };
  }

  const riskScore = Math.min(TOTAL_MAX_RISK_SCORE, Math.max(0, Math.round(totalRisk)));
  const readinessScore = Math.max(0, TOTAL_MAX_RISK_SCORE - riskScore);

  const criticalBlockers = adjustedFindings.filter(
    (f) => f.isCriticalBlocker || (f.severity === 'critical' && f.evidenceType === 'verified')
  );
  const criticalBlockerOverride = criticalBlockers.length > 0;

  let decision: ReleaseDecision;
  let decisionReason: string;

  if (criticalBlockerOverride) {
    decision = 'HOLD';
    const blockerKeys = criticalBlockers.map((b) => b.sourceId).join(', ');
    decisionReason = `HOLD forced by ${criticalBlockers.length} confirmed critical blocker(s) (${blockerKeys}), overriding numeric readiness thresholds.`;
  } else if (readinessScore >= DECISION_THRESHOLDS.GO_MIN) {
    const unavailableSources = categoryBreakdown.filter((c) => !c.dataAvailable);
    if (unavailableSources.length >= 3) {
      decision = 'INVESTIGATE';
      decisionReason = `Readiness score is ${readinessScore}/100, but ${unavailableSources.length} risk categories lack connected evidence. Verify missing Bitbucket/Confluence sources before shipping.`;
    } else {
      decision = 'GO';
      decisionReason = `Readiness score ${readinessScore}/100 meets the >= ${DECISION_THRESHOLDS.GO_MIN} GO threshold with zero confirmed critical blockers.`;
    }
  } else if (readinessScore >= DECISION_THRESHOLDS.INVESTIGATE_MIN) {
    decision = 'INVESTIGATE';
    decisionReason = `Readiness score ${readinessScore}/100 falls in the ${DECISION_THRESHOLDS.INVESTIGATE_MIN}–79 INVESTIGATE band. Remediate high-impact findings before release sign-off.`;
  } else {
    decision = 'HOLD';
    decisionReason = `Readiness score ${readinessScore}/100 is below the ${DECISION_THRESHOLDS.INVESTIGATE_MIN} threshold due to cumulative unresolved release risks.`;
  }

  const scoreExplanation = categoryBreakdown.map((c) => {
    if (!c.dataAvailable) {
      return `${c.label}: Data unavailable (0/${c.maxPoints} pts measured — unverified)`;
    }
    if (c.cappedPoints === 0) {
      return `${c.label}: 0/${c.maxPoints} pts (no findings detected)`;
    }
    return `${c.label}: ${c.cappedPoints}/${c.maxPoints} pts across ${c.findingCount} finding(s)`;
  });

  if (criticalBlockerOverride) {
    scoreExplanation.push(
      `Override Rule Applied: Confirmed critical blocker forces HOLD regardless of calculated score (${readinessScore}/100).`
    );
  }

  return {
    categoryBreakdown,
    adjustedFindings,
    riskScore,
    readinessScore,
    decision,
    decisionReason,
    criticalBlockerOverride,
    scoreExplanation,
  };
}
