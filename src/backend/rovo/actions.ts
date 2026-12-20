import { answerReleaseQuestion } from '../engine/analyst';
import { generateRemediationPlan } from '../engine/fix-planner';
import { executeConfirmedRemediation } from '../actions/remediationService';
import { runLiveReleaseAssessment } from '../services/releaseAssessmentService';
import { getAssessmentHistory } from '../storage/assessmentStore';

interface RovoActionPayload {
  projectKey?: string;
  versionId?: string;
  severity?: string;
  findingId?: string;
  question?: string;
  sourceId?: string;
  summary?: string;
  description?: string;
  issueType?: string;
  priority?: string;
  relatedIssueKey?: string;
  confirmed?: boolean;
}

interface RovoContext {
  accountId?: string;
  siteUrl?: string;
}

async function resolveAssessment(projectKey: string, versionId?: string) {
  // runLiveReleaseAssessment applies the cache age limit itself.
  return runLiveReleaseAssessment({
    projectKey,
    versionId,
    versionName: versionId,
  });
}

export async function getReleaseHealth(payload: RovoActionPayload) {
  if (!payload.projectKey) {
    return { error: 'projectKey is required.' };
  }
  const assessment = await resolveAssessment(payload.projectKey, payload.versionId);
  return {
    projectKey: assessment.projectKey,
    versionName: assessment.versionName,
    decision: assessment.decision,
    decisionReason: assessment.decisionReason,
    readinessScore: assessment.readinessScore,
    riskScore: assessment.riskScore,
    criticalBlockerOverride: assessment.criticalBlockerOverride,
    assessmentConfidence: assessment.assessmentConfidence,
    integrationCoverage: assessment.integrationCoverage,
    missingData: assessment.missingData,
    generatedAt: assessment.generatedAt,
    riskSummary: {
      total: assessment.risks.length,
      critical: assessment.risks.filter((r) => r.severity === 'critical').length,
      high: assessment.risks.filter((r) => r.severity === 'high').length,
      medium: assessment.risks.filter((r) => r.severity === 'medium').length,
      low: assessment.risks.filter((r) => r.severity === 'low').length,
    },
  };
}

export async function getReleaseRisks(payload: RovoActionPayload) {
  if (!payload.projectKey) {
    return { error: 'projectKey is required.' };
  }
  const assessment = await resolveAssessment(payload.projectKey, payload.versionId);
  const severity = payload.severity?.toLowerCase();
  const risks = severity
    ? assessment.risks.filter((r) => r.severity === severity)
    : assessment.risks;

  return {
    projectKey: assessment.projectKey,
    versionName: assessment.versionName,
    decision: assessment.decision,
    count: risks.length,
    risks: risks.map((r) => ({
      id: r.id,
      category: r.category,
      severity: r.severity,
      title: r.title,
      explanation: r.explanation,
      sourcePlatform: r.sourcePlatform,
      sourceId: r.sourceId,
      sourceUrl: r.sourceUrl,
      contribution: r.contribution,
      confidence: r.confidence,
      evidenceType: r.evidenceType,
      recommendation: r.recommendation,
    })),
  };
}

export async function investigateRisk(payload: RovoActionPayload) {
  if (!payload.projectKey) {
    return { error: 'projectKey is required.' };
  }
  const assessment = await resolveAssessment(payload.projectKey, payload.versionId);

  if (payload.findingId) {
    const target = payload.findingId.toLowerCase();
    const match = assessment.risks.find(
      (r) => r.id.toLowerCase() === target || r.sourceId.toLowerCase() === target
    );
    if (match) {
      return {
        found: true,
        finding: match,
        releaseDecision: assessment.decision,
        readinessScore: assessment.readinessScore,
      };
    }
  }

  const history = await getAssessmentHistory(assessment.projectKey, assessment.versionId).catch(
    () => []
  );
  const previous = history.length > 1 ? history[1] : null;

  return answerReleaseQuestion({
    question: payload.question ?? 'Why is this release risky?',
    assessment,
    previousAssessment: previous,
  });
}

export async function generateFixPlan(payload: RovoActionPayload) {
  if (!payload.projectKey) {
    return { error: 'projectKey is required.' };
  }
  const assessment = await resolveAssessment(payload.projectKey, payload.versionId);
  const actions = generateRemediationPlan(assessment);
  return {
    projectKey: assessment.projectKey,
    versionName: assessment.versionName,
    decision: assessment.decision,
    actionCount: actions.length,
    actions: actions.map((a) => ({
      rank: a.rank,
      id: a.id,
      title: a.title,
      severity: a.severity,
      riskContribution: a.riskContribution,
      suggestedPriority: a.suggestedPriority,
      suggestedOwner: a.suggestedOwner,
      expectedBenefit: a.expectedBenefit,
      relatedSourceId: a.relatedSourceId,
      proposedJiraIssue: a.proposedJiraIssue,
    })),
  };
}

export async function getReleaseEvidence(payload: RovoActionPayload) {
  if (!payload.projectKey) {
    return { error: 'projectKey is required.' };
  }
  const assessment = await resolveAssessment(payload.projectKey, payload.versionId);
  const findings = payload.sourceId
    ? assessment.risks.filter(
        (r) => r.sourceId.toLowerCase() === payload.sourceId!.toLowerCase()
      )
    : assessment.risks;

  return {
    projectKey: assessment.projectKey,
    versionName: assessment.versionName,
    integrationCoverage: assessment.integrationCoverage,
    assessmentConfidence: assessment.assessmentConfidence,
    missingData: assessment.missingData,
    evidence: findings.map((f) => ({
      id: f.id,
      sourceId: f.sourceId,
      sourcePlatform: f.sourcePlatform,
      sourceUrl: f.sourceUrl,
      evidenceType: f.evidenceType,
      confidence: f.confidence,
      detectedAt: f.detectedAt,
      evidenceDetails: f.evidenceDetails,
    })),
  };
}

export async function createRemediationTask(
  payload: RovoActionPayload,
  context?: RovoContext
) {
  if (!payload.projectKey || !payload.summary || !payload.description) {
    return {
      status: 'INVALID_INPUT',
      error: 'projectKey, summary, and description are required.',
    };
  }

  const issueType = payload.issueType === 'Bug' ? 'Bug' : 'Task';
  const priority =
    payload.priority === 'Highest' ||
    payload.priority === 'High' ||
    payload.priority === 'Medium' ||
    payload.priority === 'Low'
      ? payload.priority
      : 'High';

  return executeConfirmedRemediation({
    actionId: `rovo-${Date.now()}`,
    confirmed: payload.confirmed === true,
    actorAccountId: context?.accountId,
    siteBaseUrl: context?.siteUrl,
    draft: {
      projectKey: payload.projectKey,
      summary: payload.summary,
      description: payload.description,
      issueType,
      priority,
      relatedIssueKey: payload.relatedIssueKey,
      labels: ['shipshield-remediation', 'rovo-guardian'],
    },
  });
}
