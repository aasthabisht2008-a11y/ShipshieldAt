import type {
  AnalystCitation,
  AnalystQueryRequest,
  AnalystQueryResponse,
  RiskFinding,
} from '../../shared/types/release';
import { generateRemediationPlan } from './fix-planner';

function toCitation(f: RiskFinding): AnalystCitation {
  return {
    findingId: f.id,
    sourceId: f.sourceId,
    sourcePlatform: f.sourcePlatform,
    title: f.title,
    severity: f.severity,
    evidenceType: f.evidenceType,
    sourceUrl: f.sourceUrl,
  };
}

/**
 * Evidence-grounded Release Analyst engine.
 * Answers natural-language release questions strictly from verified assessment data,
 * never altering deterministic scores or fabricating source identifiers.
 */
export function answerReleaseQuestion(
  req: AnalystQueryRequest,
  nowIso = new Date().toISOString()
): AnalystQueryResponse {
  const { question, assessment, previousAssessment } = req;
  const q = question.trim().toLowerCase();
  const plan = generateRemediationPlan(assessment);

  const criticalFindings = assessment.risks.filter(
    (r) => r.severity === 'critical' || r.isCriticalBlocker
  );
  const bugFindings = assessment.risks.filter(
    (r) => r.category === 'critical_bugs' || r.category === 'high_bugs'
  );
  const prAndReviewFindings = assessment.risks.filter(
    (r) => r.category === 'risky_pull_requests' || r.category === 'missing_reviews'
  );
  const pipelineFindings = assessment.risks.filter((r) => r.category === 'failed_pipelines');
  const depFindings = assessment.risks.filter((r) => r.category === 'blocked_dependencies');
  const docFindings = assessment.risks.filter(
    (r) => r.category === 'documentation_inconsistencies'
  );

  let focusedFindings = assessment.risks.slice(0, 5);
  let executiveSummary = '';

  if (q.includes('change') || q.includes('previous') || q.includes('diff') || q.includes('trend')) {
    if (previousAssessment && previousAssessment.readinessScore !== null && assessment.readinessScore !== null) {
      const delta = assessment.readinessScore - previousAssessment.readinessScore;
      const direction = delta > 0 ? `improved by +${delta} points` : delta < 0 ? `dropped by ${Math.abs(delta)} points` : 'remained unchanged';
      executiveSummary = `Compared with the previous assessment (${previousAssessment.generatedAt.slice(0, 16).replace('T', ' ')} UTC), ${assessment.versionName} readiness ${direction} from ${previousAssessment.readinessScore}/100 (${previousAssessment.decision}) to ${assessment.readinessScore}/100 (${assessment.decision}). Active findings changed from ${previousAssessment.riskCount} to ${assessment.risks.length}.`;
    } else {
      executiveSummary = `No earlier assessment snapshot is available for comparison against the current ${assessment.versionName} evaluation (${assessment.decision}, readiness ${assessment.readinessScore ?? 'N/A'}/100).`;
    }
  } else if (q.includes('blocker') || q.includes('critical') || q.includes('ship now') || q.includes('what happens')) {
    focusedFindings = criticalFindings.length > 0 ? criticalFindings : assessment.risks.slice(0, 4);
    if (assessment.decision === 'HOLD') {
      executiveSummary = `Shipping ${assessment.versionName} right now carries unacceptable risk (${assessment.decision}, readiness ${assessment.readinessScore ?? 'N/A'}/100). ${criticalFindings.length} confirmed critical blocker(s) (${criticalFindings.map((c) => c.sourceId).join(', ')}) force a HOLD decision until resolved.`;
    } else {
      executiveSummary = `${assessment.versionName} currently evaluates to ${assessment.decision} with readiness ${assessment.readinessScore ?? 'N/A'}/100 and ${criticalFindings.length} critical blockers.`;
    }
  } else if (q.includes('bug')) {
    focusedFindings = bugFindings;
    executiveSummary =
      bugFindings.length > 0
        ? `There are ${bugFindings.length} unresolved critical/high bug finding(s) in ${assessment.versionName}. Highest priority is ${bugFindings[0].sourceId} (${bugFindings[0].severity.toUpperCase()}), contributing ${bugFindings[0].contribution} risk points.`
        : `No unresolved critical or high-priority bugs were detected in ${assessment.versionName}.`;
  } else if (q.includes('pull request') || q.includes('pr') || q.includes('review')) {
    focusedFindings = prAndReviewFindings;
    executiveSummary =
      prAndReviewFindings.length > 0
        ? `${prAndReviewFindings.length} pull request / review finding(s) require attention before releasing ${assessment.versionName}, including unmerged changes or missing reviewer approvals.`
        : `No unmerged risky pull requests or missing review approvals were detected across verified repositories.`;
  } else if (q.includes('pipeline') || q.includes('build') || q.includes('ci')) {
    focusedFindings = pipelineFindings;
    executiveSummary =
      pipelineFindings.length > 0
        ? `${pipelineFindings.length} failed pipeline run(s) impact ${assessment.versionName}, led by ${pipelineFindings[0].sourceId}.`
        : `All verified pipeline runs for ${assessment.versionName} succeeded.`;
  } else if (q.includes('dependenc') || q.includes('block')) {
    focusedFindings = depFindings;
    executiveSummary =
      depFindings.length > 0
        ? `${depFindings.length} dependency blocker finding(s) are active in ${assessment.versionName}. Unresolved upstream issues prevent clean release completion.`
        : `No unresolved blocking Jira dependency links were found for ${assessment.versionName}.`;
  } else if (q.includes('doc') || q.includes('confluence') || q.includes('note')) {
    focusedFindings = docFindings;
    executiveSummary =
      docFindings.length > 0
        ? `${docFindings.length} Confluence documentation gap(s) or version mismatches were identified for ${assessment.versionName}.`
        : `Confluence release documentation checks passed for verified spaces.`;
  } else if (q.includes('first') || q.includes('fix') || q.includes('priorit')) {
    focusedFindings = assessment.risks.slice(0, 5);
    executiveSummary =
      plan.length > 0
        ? `First action for ${assessment.versionName}: ${plan[0].title} (${plan[0].severity.toUpperCase()}). Addressing the top ${Math.min(3, plan.length)} items addresses the primary drivers of the ${assessment.riskScore ?? 0}/100 risk score.`
        : `No remediation actions are currently required for ${assessment.versionName}.`;
  } else {
    // General readiness summary ("Can we ship this release?", "Why is this release risky?")
    if (assessment.decision === 'INCOMPLETE') {
      executiveSummary = `Cannot recommend shipping ${assessment.versionName}: assessment is INCOMPLETE because core Jira release data could not be retrieved.`;
    } else if (assessment.decision === 'HOLD') {
      executiveSummary = `Do NOT ship ${assessment.versionName}. Deterministic evaluation returned HOLD with a Readiness Score of ${assessment.readinessScore}/100 (Risk Score: ${assessment.riskScore}/100). ${assessment.decisionReason}`;
    } else if (assessment.decision === 'INVESTIGATE') {
      executiveSummary = `Proceed with caution on ${assessment.versionName}: Decision is INVESTIGATE with Readiness ${assessment.readinessScore}/100 (Risk Score: ${assessment.riskScore}/100). Resolve or accept the active findings before sign-off.`;
    } else {
      executiveSummary = `${assessment.versionName} evaluates to GO with Readiness ${assessment.readinessScore}/100 (Risk Score: ${assessment.riskScore}/100) and zero confirmed critical blockers.`;
    }
  }

  const mainRisks =
    focusedFindings.length > 0
      ? focusedFindings.map(
          (f) =>
            `[${f.severity.toUpperCase()} · ${f.evidenceType === 'verified' ? 'Verified' : 'Inferred'}] ${f.title} — ${f.explanation} (${f.contribution} risk pts)`
        )
      : ['No active risk findings matched this query across verified sources.'];

  const recommendedActions =
    plan.length > 0
      ? plan.slice(0, 4).map(
          (item) =>
            `${item.rank}. ${item.title} (${item.suggestedPriority}) — ${item.expectedBenefit}. Owner: ${item.suggestedOwner}.`
        )
      : ['No corrective actions needed. Monitor release cut and post-deploy telemetry.'];

  const confidenceParts: string[] = [
    `Assessment confidence: ${assessment.assessmentConfidence ?? 'Unavailable'}% · Integration coverage: ${assessment.integrationCoverage}%.`,
  ];
  if (assessment.missingData.length > 0) {
    confidenceParts.push(`Missing or partial sources: ${assessment.missingData.join(' ')}`);
  } else {
    confidenceParts.push('All configured Atlassian data sources reported coverage for this run.');
  }
  if (assessment.isDemoData) {
    confidenceParts.push('Note: This analysis is computed over DEMO DATA (NOVA fixtures), not live Atlassian site records.');
  }

  return {
    id: `analyst-${Date.now()}`,
    question,
    generatedAt: nowIso,
    executiveSummary,
    releaseDecision: {
      decision: assessment.decision,
      readinessScore: assessment.readinessScore,
      riskScore: assessment.riskScore,
      criticalBlockerOverride: assessment.criticalBlockerOverride,
    },
    mainRisks,
    supportingEvidence: focusedFindings.map(toCitation),
    recommendedActions,
    confidenceAndMissingInfo: confidenceParts.join(' '),
    mode: 'deterministic_grounded',
  };
}
