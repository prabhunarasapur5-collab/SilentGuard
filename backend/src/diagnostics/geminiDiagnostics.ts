import { z } from 'zod';
import { buildDeterministicDiagnosticReport } from './fallbackDiagnostics';
import type {
  DiagnosticGenerationInput,
  DiagnosticGeneratorFn,
  DiagnosticGeneratorResult,
} from './types';

const geminiOutputSchema = z.object({
  summary: z.string().trim().min(1),
  keyFindings: z.array(z.string().trim().min(1)).max(15),
  likelyCauses: z.array(
    z.object({
      text: z.string().trim().min(1),
      confidence: z.enum(['high', 'medium', 'low']),
      basedOnIssueIds: z.array(z.string()),
    }),
  ),
  recommendedActions: z.array(z.string().trim().min(1)).max(15),
  limitations: z.array(z.string().trim().min(1)).min(1),
});

function buildPromptPayload(input: DiagnosticGenerationInput) {
  return {
    targetUrl: input.targetUrl,
    summary: input.summary,
    unreachableUrls: input.unreachableUrls,
    notEvaluatedCheckIds: input.notEvaluatedCheckIds,
    issues: input.issues.map((issue) => ({
      id: issue.id,
      title: issue.title,
      description: issue.description,
      category: issue.category,
      severity: issue.severity,
      confidence: issue.confidence,
      pageUrl: issue.pageUrl,
      evidence: issue.evidence,
      suggestedInvestigation: issue.suggestedInvestigation,
    })),
  };
}

export function createGeminiDiagnosticGenerator(options: {
  apiKey: string;
  model: string;
  timeoutMs?: number;
}): DiagnosticGeneratorFn {
  const apiKey = options.apiKey.trim();
  const model = options.model.trim() || 'gemini-2.5-flash';
  const timeoutMs = options.timeoutMs ?? 15000;

  return async (
    input: DiagnosticGenerationInput,
  ): Promise<DiagnosticGeneratorResult> => {
    if (!apiKey) {
      return buildDeterministicDiagnosticReport(
        input,
        'Diagnostics generated deterministically from recorded evidence (AI provider key not configured).',
      );
    }

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const systemInstruction = [
        'You are the SilentGuard diagnostic explainer.',
        'Summarize ONLY the provided scan summary, issues, and evidence.',
        'Do NOT invent new issues, unrecorded logs, database states, source code paths, or confirmed root causes.',
        'Every entry in likelyCauses must be phrased as a hypothesis/possibility (e.g., "may", "could") and must reference real issue IDs from the input in basedOnIssueIds.',
        'Always include honest scan limitations (unauthenticated public scan, no database/code access, any unreachable URLs or notEvaluatedCheckIds).',
        'Return strict JSON matching { "summary": string, "keyFindings": string[], "likelyCauses": [{ "text": string, "confidence": "high"|"medium"|"low", "basedOnIssueIds": string[] }], "recommendedActions": string[], "limitations": string[] }.',
      ].join(' ');

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: JSON.stringify(buildPromptPayload(input)),
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
      });

      if (!response.ok) {
        return buildDeterministicDiagnosticReport(
          input,
          `Diagnostics fell back to deterministic mode after AI provider returned HTTP ${response.status}.`,
        );
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };

      const rawText =
        payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      if (!rawText) {
        return buildDeterministicDiagnosticReport(
          input,
          'Diagnostics fell back to deterministic mode because AI provider returned an empty response.',
        );
      }

      const parsedJson = JSON.parse(rawText);
      const validated = geminiOutputSchema.parse(parsedJson);

      const validIssueIds = new Set(input.issues.map((i) => i.id));
      const groundedCauses = validated.likelyCauses
        .map((cause) => ({
          text: cause.text,
          confidence: cause.confidence,
          basedOnIssueIds: cause.basedOnIssueIds.filter((id) =>
            validIssueIds.has(id),
          ),
        }))
        .filter((cause) =>
          input.issues.length === 0 ? false : cause.basedOnIssueIds.length > 0,
        );

      if (input.issues.length > 0 && groundedCauses.length === 0) {
        return buildDeterministicDiagnosticReport(
          input,
          'Diagnostics fell back to deterministic mode because AI output lacked grounded issue IDs.',
        );
      }

      const limitations = [...validated.limitations];
      const baseLimitation =
        'The scan ran against publicly reachable pages without authentication; private databases, source code, and authenticated workflows were not inspected.';
      if (!limitations.some((l) => l.toLowerCase().includes('authentication'))) {
        limitations.push(baseLimitation);
      }

      return {
        provider: 'gemini',
        report: {
          scanId: input.scanId,
          generatedAt: new Date().toISOString(),
          summary: validated.summary,
          keyFindings: validated.keyFindings,
          likelyCauses: groundedCauses,
          recommendedActions: validated.recommendedActions,
          limitations,
        },
      };
    } catch {
      return buildDeterministicDiagnosticReport(
        input,
        'Diagnostics fell back to deterministic mode because AI provider was unavailable.',
      );
    }
  };
}
