import type { DiagnosticReport, LikelyCause } from '../types/api';
import type {
  DiagnosticGenerationInput,
  DiagnosticGeneratorResult,
} from './types';

function formatIssueBreakdown(input: DiagnosticGenerationInput): string {
  const { critical, high, medium, low, info } = input.summary;
  const total = critical + high + medium + low + info;

  if (total === 0) {
    return `The scan checked ${input.summary.pagesChecked} page(s) and ${input.summary.requestsChecked} network request(s) for ${input.targetUrl} and observed no rule-based failures.`;
  }

  const parts: string[] = [];
  if (critical > 0) parts.push(`${critical} critical`);
  if (high > 0) parts.push(`${high} high`);
  if (medium > 0) parts.push(`${medium} medium`);
  if (low > 0) parts.push(`${low} low`);
  if (info > 0) parts.push(`${info} info`);

  return `The scan checked ${input.summary.pagesChecked} page(s) and ${input.summary.requestsChecked} network request(s) for ${input.targetUrl} and recorded ${total} issue(s) (${parts.join(', ')}).`;
}

export function buildDeterministicDiagnosticReport(
  input: DiagnosticGenerationInput,
  aiFallbackReason?: string,
): DiagnosticGeneratorResult {
  const keyFindings =
    input.issues.length > 0
      ? input.issues
          .slice(0, 8)
          .map(
            (issue) =>
              `[${issue.severity.toUpperCase()}] ${issue.title} on ${issue.pageUrl}`,
          )
      : [
          `No deterministic browser, network, broken-link, or assertion failures were observed across ${input.summary.pagesChecked} checked page(s).`,
        ];

  const likelyCauses: LikelyCause[] = input.issues.slice(0, 6).map((issue) => ({
    text: `Observed evidence indicates ${issue.description.charAt(0).toLowerCase()}${issue.description.slice(1)} This may point to an underlying server, routing, client script, or rendering issue on ${issue.pageUrl}.`,
    confidence: issue.confidence,
    basedOnIssueIds: [issue.id],
  }));

  const actionSet = new Set<string>();
  for (const issue of input.issues) {
    if (issue.suggestedInvestigation.trim().length > 0) {
      actionSet.add(issue.suggestedInvestigation.trim());
    }
    if (actionSet.size >= 8) {
      break;
    }
  }

  if (actionSet.size === 0) {
    actionSet.add(
      'Review the checked pages and configure additional text_present or element_visible assertions if critical user-facing elements need verification.',
    );
  }

  const limitations: string[] = [
    'The scan ran against publicly reachable pages without authentication; private databases, source code, and authenticated user journeys were not inspected.',
    'Single-run navigation timing samples are not a full Core Web Vitals assessment.',
  ];

  if (input.unreachableUrls.length > 0) {
    limitations.push(
      `${input.unreachableUrls.length} target/discovered URL(s) could not be loaded cleanly during this scan.`,
    );
  }

  if (input.notEvaluatedCheckIds.length > 0) {
    limitations.push(
      `${input.notEvaluatedCheckIds.length} configured assertion check(s) were marked not_evaluated because their target pages did not load or were not reached.`,
    );
  }

  if (aiFallbackReason) {
    limitations.push(aiFallbackReason);
  }

  const report: DiagnosticReport = {
    scanId: input.scanId,
    generatedAt: new Date().toISOString(),
    summary: formatIssueBreakdown(input),
    keyFindings,
    likelyCauses,
    recommendedActions: Array.from(actionSet),
    limitations,
  };

  return {
    report,
    provider: 'fallback',
  };
}
