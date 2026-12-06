import { ProjectCheckInput, ProjectCheckType } from '../types/silentguard';

export interface ValidationResult {
  valid: boolean;
  normalizedValue?: string;
  error?: string;
  warning?: string;
}

export const MAX_PROJECT_CHECKS = 20;

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
];

export function validateProjectUrl(rawInput: string): ValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Enter a deployed website URL (for example, https://app.example.com).',
    };
  }

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      error: 'The URL format is invalid. Include a valid domain such as https://app.example.com.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      error: 'Only http:// and https:// URLs are supported.',
    };
  }

  if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
    return {
      valid: false,
      error: 'Enter a full hostname with a domain extension (for example, example.com).',
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      error: 'URLs cannot contain spaces.',
    };
  }

  const isPrivateHost = PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(parsed.hostname));
  let warning: string | undefined;

  if (isPrivateHost) {
    warning =
      'Local or private network addresses cannot be reached by a remote SilentGuard backend unless a tunnel or private runner is configured.';
  } else if (parsed.protocol === 'http:') {
    warning =
      'Unencrypted HTTP target detected. SilentGuard recommends HTTPS endpoints for production deployments.';
  }

  const normalized = parsed.toString().replace(/\/$/, '');
  return {
    valid: true,
    normalizedValue: normalized,
    warning,
  };
}

export function validateProjectName(rawName: string): ValidationResult {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { valid: false, error: 'Project name is required.' };
  }
  if (trimmed.length < 2) {
    return { valid: false, error: 'Project name must be at least 2 characters.' };
  }
  if (trimmed.length > 80) {
    return { valid: false, error: 'Project name must be 80 characters or fewer.' };
  }
  return { valid: true, normalizedValue: trimmed };
}

export interface CheckValidationResult {
  valid: boolean;
  error?: string;
  normalizedCheck?: ProjectCheckInput;
}

export function validateProjectCheck(
  check: ProjectCheckInput,
  projectUrl: string
): CheckValidationResult {
  const nameCheck = validateProjectName(check.name);
  if (!nameCheck.valid || !nameCheck.normalizedValue) {
    return { valid: false, error: nameCheck.error ?? 'Assertion name is required.' };
  }

  let baseOrigin: string;
  try {
    baseOrigin = new URL(projectUrl).origin;
  } catch {
    return { valid: false, error: 'Project base URL is invalid.' };
  }

  const rawPageUrl = check.pageUrl.trim();
  if (!rawPageUrl) {
    return { valid: false, error: 'Page URL is required.' };
  }

  let resolvedPageUrl: URL;
  try {
    resolvedPageUrl = rawPageUrl.startsWith('/')
      ? new URL(rawPageUrl, baseOrigin)
      : new URL(rawPageUrl);
  } catch {
    return {
      valid: false,
      error: 'Enter a valid page URL (or path like /checkout) on the same origin as the project.',
    };
  }

  if (resolvedPageUrl.protocol !== 'https:' && resolvedPageUrl.protocol !== 'http:') {
    return { valid: false, error: 'Assertion page URL must use http:// or https://.' };
  }

  if (resolvedPageUrl.origin !== baseOrigin) {
    return {
      valid: false,
      error: `Page URL must match the project origin (${baseOrigin}). Cross-origin assertions are not allowed.`,
    };
  }

  const trimmedSelector = check.selector?.trim() || undefined;
  const trimmedExpectedText = check.expectedText?.trim() || undefined;

  if (check.type === ProjectCheckType.ElementVisible && !trimmedSelector) {
    return {
      valid: false,
      error: 'CSS selector is required for element_visible assertions.',
    };
  }

  if (check.type === ProjectCheckType.TextPresent && !trimmedExpectedText) {
    return {
      valid: false,
      error: 'Expected text is required for text_present assertions.',
    };
  }

  return {
    valid: true,
    normalizedCheck: {
      type: check.type,
      name: nameCheck.normalizedValue,
      pageUrl: resolvedPageUrl.toString(),
      ...(trimmedSelector ? { selector: trimmedSelector } : {}),
      ...(check.type === ProjectCheckType.TextPresent && trimmedExpectedText
        ? { expectedText: trimmedExpectedText }
        : {}),
      severity: check.severity,
      enabled: check.enabled,
    },
  };
}
