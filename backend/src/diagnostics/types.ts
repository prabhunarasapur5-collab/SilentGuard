import type {
  DetectedIssue,
  DiagnosticReport,
  ScanSummary,
} from '../types/api';

export interface DiagnosticGenerationInput {
  scanId: string;
  targetUrl: string;
  summary: ScanSummary;
  issues: DetectedIssue[];
  unreachableUrls: string[];
  notEvaluatedCheckIds: string[];
}

export interface DiagnosticGeneratorResult {
  report: DiagnosticReport;
  provider: 'gemini' | 'fallback' | 'custom';
}

export type DiagnosticGeneratorFn = (
  input: DiagnosticGenerationInput,
) => Promise<DiagnosticGeneratorResult>;
