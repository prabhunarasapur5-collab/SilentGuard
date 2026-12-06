import { randomUUID } from 'node:crypto';
import type { CheckRepository } from '../db/repositories/checkRepository';
import type { ProjectRepository } from '../db/repositories/projectRepository';
import { AppError } from '../middleware/errorHandler';
import { putChecksSchema } from '../schemas/check.schema';
import type { ProjectCheck } from '../types/api';
import { parseAndNormalizeHttpUrl } from './urlSecurity';

export class CheckService {
  constructor(
    private readonly projectRepo: ProjectRepository,
    private readonly checkRepo: CheckRepository,
  ) {}

  getChecksForProject(projectId: string): ProjectCheck[] {
    const project = this.projectRepo.findById(projectId);
    if (!project) {
      throw new AppError(
        404,
        'NOT_FOUND',
        `Project ${projectId} was not found.`,
      );
    }

    return this.checkRepo.listByProjectId(projectId);
  }

  replaceChecksForProject(
    projectId: string,
    rawBody: unknown,
  ): ProjectCheck[] {
    const project = this.projectRepo.findById(projectId);
    if (!project) {
      throw new AppError(
        404,
        'NOT_FOUND',
        `Project ${projectId} was not found.`,
      );
    }

    const parsed = putChecksSchema.parse(rawBody ?? {});
    const projectOrigin = new URL(project.url).origin;

    const preparedChecks: ProjectCheck[] = parsed.checks.map((item, index) => {
      const { parsed: pageParsed, normalizedUrl } = parseAndNormalizeHttpUrl(
        item.pageUrl,
        `checks.${index}.pageUrl`,
      );

      if (pageParsed.origin !== projectOrigin) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Check pageUrl must belong to the registered project origin.',
          [
            {
              field: `checks.${index}.pageUrl`,
              issue: `Origin ${pageParsed.origin} does not match project origin ${projectOrigin}`,
            },
          ],
        );
      }

      const check: ProjectCheck = {
        id: `chk_${randomUUID()}`,
        type: item.type,
        name: item.name,
        pageUrl: normalizedUrl,
        severity: item.severity,
        enabled: item.enabled,
      };

      if (item.selector !== undefined && item.selector !== null) {
        check.selector = item.selector.trim();
      }
      if (item.type === 'text_present' && item.expectedText !== undefined) {
        check.expectedText = item.expectedText;
      }

      return check;
    });

    const now = new Date().toISOString();
    return this.checkRepo.replaceForProject(projectId, preparedChecks, now);
  }
}
