export type RiskCategory =
  | 'critical_bugs'
  | 'high_bugs'
  | 'blocked_dependencies'
  | 'risky_pull_requests'
  | 'failed_pipelines'
  | 'missing_reviews'
  | 'documentation_inconsistencies';

export type RiskSeverity = 'critical' | 'high' | 'medium' | 'low';

export type SourcePlatform = 'jira' | 'bitbucket' | 'confluence';

export type EvidenceType = 'verified' | 'inferred';

export type ReleaseDecision = 'GO' | 'HOLD' | 'INVESTIGATE' | 'INCOMPLETE';

export type IntegrationPlatform = 'jira' | 'bitbucket' | 'confluence' | 'rovo';

export type ConnectionStatus =
  | 'connected'
  | 'partial'
  | 'disconnected'
  | 'permission_denied'
  | 'error'
  | 'unsupported';

export type DataMode = 'demo' | 'live';

export interface RiskFinding {
  id: string;
  category: RiskCategory;
  severity: RiskSeverity;
  title: string;
  explanation: string;
  sourcePlatform: SourcePlatform;
  sourceId: string;
  sourceUrl?: string;
  detectedAt: string;
  confidence: number;
  contribution: number;
  recommendation: string;
  evidenceType: EvidenceType;
  isCriticalBlocker?: boolean;
  evidenceDetails: string[];
  ownerHint?: string;
}

export interface IntegrationStatus {
  platform: IntegrationPlatform;
  label: string;
  connectionStatus: ConnectionStatus;
  permissionStatus: 'granted' | 'partial' | 'denied' | 'missing_scope' | 'not_configured';
  lastSuccessfulSync: string | null;
  lastError: string | null;
  dataCoverage: number;
  freshnessMinutes: number | null;
  sourceMechanism: string;
  limitationNote?: string;
}

export interface CategoryScoreBreakdown {
  category: RiskCategory;
  label: string;
  maxPoints: number;
  rawPoints: number;
  cappedPoints: number;
  findingCount: number;
  dataAvailable: boolean;
}

export interface ReleaseMetricsSummary {
  totalIssues: number;
  resolvedIssues: number;
  openBugs: number;
  criticalBugs: number;
  highBugs: number;
  blockedIssues: number;
  totalPullRequests: number;
  openPullRequests: number;
  missingReviewPullRequests: number;
  totalPipelines: number;
  failedPipelines: number;
  confluenceDocsFound: number;
  documentationIssues: number;
  issueStatusBreakdown: Array<{ status: string; count: number }>;
  bugSeverityBreakdown: Array<{ severity: string; count: number }>;
}

export interface ReleaseAssessment {
  id: string;
  projectKey: string;
  projectName?: string;
  versionId: string;
  versionName: string;
  readinessScore: number | null;
  riskScore: number | null;
  decision: ReleaseDecision;
  decisionReason: string;
  criticalBlockerOverride: boolean;
  assessmentConfidence: number | null;
  integrationCoverage: number;
  risks: RiskFinding[];
  categoryBreakdown: CategoryScoreBreakdown[];
  metricsSummary: ReleaseMetricsSummary;
  integrationStatus: IntegrationStatus[];
  generatedAt: string;
  stale: boolean;
  missingData: string[];
  scoreExplanation: string[];
  isDemoData: boolean;
}

export interface NormalizedIssueLink {
  type: string;
  direction: 'inward' | 'outward';
  linkedIssueKey: string;
  linkedIssueStatus?: string;
  linkedIssueResolved?: boolean;
  linkedIssueSummary?: string;
}

export interface NormalizedJiraIssue {
  id: string;
  key: string;
  summary: string;
  issueType: string;
  priority: string;
  status: string;
  statusCategory: 'To Do' | 'In Progress' | 'Done';
  resolved: boolean;
  resolutionName?: string;
  assignee?: string;
  labels: string[];
  fixVersions: string[];
  dueDate?: string;
  updatedAt: string;
  url?: string;
  links: NormalizedIssueLink[];
}

export interface NormalizedPullRequest {
  id: string;
  title: string;
  repository: string;
  sourceBranch: string;
  targetBranch: string;
  state: 'OPEN' | 'MERGED' | 'DECLINED';
  author: string;
  reviewers: Array<{ name: string; approved: boolean }>;
  approvalCount: number;
  requiredApprovals: number;
  reviewDataAvailable: boolean;
  linkedIssueKeys: string[];
  updatedAt: string;
  ageHours: number;
  url?: string;
}

export interface NormalizedPipelineRun {
  id: string;
  name: string;
  repository: string;
  branch: string;
  commitHash?: string;
  state: 'SUCCESSFUL' | 'FAILED' | 'IN_PROGRESS' | 'STOPPED';
  stage?: string;
  failureSummary?: string;
  repeatedFailureCount: number;
  finishedAt: string;
  url?: string;
}

export interface NormalizedConfluenceDoc {
  id: string;
  title: string;
  spaceKey: string;
  docType: 'release_notes' | 'test_plan' | 'known_issues' | 'deployment_checklist' | 'other';
  versionMentioned?: string;
  mentionedIssueKeys: string[];
  lastUpdatedAt: string;
  daysSinceUpdated: number;
  url?: string;
  excerpt?: string;
}

export interface NormalizedReleaseInput {
  projectKey: string;
  projectName: string;
  versionId: string;
  versionName: string;
  releaseDate?: string;
  released: boolean;
  issues: NormalizedJiraIssue[];
  pullRequests: NormalizedPullRequest[];
  pipelines: NormalizedPipelineRun[];
  confluenceDocs: NormalizedConfluenceDoc[];
  integrations: IntegrationStatus[];
  isDemoData: boolean;
  expectedDocTypes?: Array<'release_notes' | 'test_plan' | 'known_issues' | 'deployment_checklist'>;
}

export interface ProposedJiraIssue {
  projectKey: string;
  summary: string;
  description: string;
  issueType: 'Task' | 'Bug';
  priority: 'Highest' | 'High' | 'Medium' | 'Low';
  suggestedAssignee?: string;
  relatedIssueKey?: string;
  labels: string[];
}

export interface RemediationAction {
  id: string;
  findingId: string;
  rank: number;
  title: string;
  explanation: string;
  relatedRiskTitle: string;
  severity: RiskSeverity;
  riskContribution: number;
  confidence: number;
  evidenceSummary: string;
  suggestedPriority: 'Highest' | 'High' | 'Medium' | 'Low';
  suggestedOwner: string;
  expectedBenefit: string;
  relatedSourceId: string;
  relatedSourceUrl?: string;
  status: 'pending' | 'approved' | 'created' | 'dismissed';
  proposedJiraIssue: ProposedJiraIssue;
  createdJiraKey?: string;
  createdJiraUrl?: string;
  executedAt?: string;
}

export interface AssessmentHistoryEntry {
  id: string;
  projectKey: string;
  versionId: string;
  versionName: string;
  readinessScore: number | null;
  riskScore: number | null;
  decision: ReleaseDecision;
  assessmentConfidence: number | null;
  integrationCoverage: number;
  riskCount: number;
  criticalCount: number;
  highCount: number;
  generatedAt: string;
  isDemoData: boolean;
  topFindingIds: string[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actionType: 'ASSESSMENT_RUN' | 'REMEDIATION_CREATED' | 'SETTINGS_UPDATED';
  projectKey: string;
  versionName?: string;
  targetKey?: string;
  summary: string;
  confirmedByUser: boolean;
  isDemoData: boolean;
}

export interface ProjectSummary {
  id: string;
  key: string;
  name: string;
  style?: string;
  avatarUrl?: string;
}

export interface ReleaseVersion {
  id: string;
  name: string;
  description?: string;
  released: boolean;
  archived: boolean;
  releaseDate?: string;
  projectKey: string;
}

export interface AnalystQueryRequest {
  question: string;
  assessment: ReleaseAssessment;
  previousAssessment?: AssessmentHistoryEntry | null;
}

export interface AnalystCitation {
  findingId: string;
  sourceId: string;
  sourcePlatform: SourcePlatform;
  title: string;
  severity: RiskSeverity;
  evidenceType: EvidenceType;
  sourceUrl?: string;
}

export interface AnalystQueryResponse {
  id: string;
  question: string;
  generatedAt: string;
  executiveSummary: string;
  releaseDecision: {
    decision: ReleaseDecision;
    readinessScore: number | null;
    riskScore: number | null;
    criticalBlockerOverride: boolean;
  };
  mainRisks: string[];
  supportingEvidence: AnalystCitation[];
  recommendedActions: string[];
  confidenceAndMissingInfo: string;
  mode: 'deterministic_grounded' | 'rovo_assisted';
}

export interface ShipShieldSettings {
  dataMode: DataMode;
  requireRemediationConfirmation: boolean;
  staleAssessmentThresholdMinutes: number;
  staleDocThresholdDays: number;
  requiredPrApprovals: number;
  defaultTargetBranch: string;
  enableBitbucketDevInfo: boolean;
  enableConfluenceChecks: boolean;
}


/** Bitbucket connection details as shown to the UI. The token is never returned. */
export interface BitbucketConnectionSettings {
  workspace: string;
  repositories: string[];
  email: string;
  tokenSaved: boolean;
}

/** What the Settings form submits. An empty token keeps the stored one. */
export interface BitbucketConnectionInput {
  workspace: string;
  repositories: string | string[];
  email: string;
  token?: string;
}

export interface BitbucketConnectionTestResult {
  ok: boolean;
  message: string;
  status: IntegrationStatus;
}
