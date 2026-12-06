import { randomUUID } from 'node:crypto';
import type { ProjectRepository } from '../db/repositories/projectRepository';
import { AppError } from '../middleware/errorHandler';
import {
  createProjectSchema,
  paginationQuerySchema,
} from '../schemas/project.schema';
import type { Pagination, Project } from '../types/api';
import {
  defaultDnsLookup,
  validatePublicUrl,
  type DnsLookupFn,
} from './urlSecurity';

export class ProjectService {
  constructor(
    private readonly projectRepo: ProjectRepository,
    private readonly dnsLookup: DnsLookupFn = defaultDnsLookup,
    private readonly allowLoopbackForTest = false,
  ) {}

  async createProject(rawBody: unknown): Promise<Project> {
    const parsed = createProjectSchema.parse(rawBody ?? {});
    const validatedUrl = await validatePublicUrl(
      parsed.url,
      this.dnsLookup,
      'url',
      { allowLoopbackForTest: this.allowLoopbackForTest },
    );

    const now = new Date().toISOString();
    return this.projectRepo.create({
      id: `prj_${randomUUID()}`,
      name: parsed.name,
      url: validatedUrl.normalizedUrl,
      createdAt: now,
      updatedAt: now,
    });
  }

  listProjects(rawQuery: unknown): { items: Project[]; pagination: Pagination } {
    const { limit, offset } = paginationQuerySchema.parse(rawQuery ?? {});
    const { items, total } = this.projectRepo.list(limit, offset);
    return {
      items,
      pagination: { limit, offset, total },
    };
  }

  getProjectById(projectId: string): Project {
    const project = this.projectRepo.findById(projectId);
    if (!project) {
      throw new AppError(
        404,
        'NOT_FOUND',
        `Project ${projectId} was not found.`,
      );
    }
    return project;
  }
}
