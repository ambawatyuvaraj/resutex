import { eq, and, desc } from 'drizzle-orm';
import { DEFAULT_RESUME_TEX } from '@resutex/shared';
import type { DB } from './client';
import { resumes, resumeVersions, type NewResume, type Resume, type ResumeVersion } from './schema';

export interface CreateResumeInput {
  title?: string;
  latexSource?: string;
  templateId?: string;
}

export interface UpdateResumeInput {
  title?: string;
  latexSource?: string;
  templateId?: string;
}

/**
 * Data-access for résumés and their version history. Synchronous (better-sqlite3).
 * EVERY method is scoped to a `userId` so one user can never read or mutate
 * another user's résumés — this is the per-user isolation boundary.
 */
export function createResumeRepository(db: DB) {
  function get(id: string, userId: string): Resume | undefined {
    return db
      .select()
      .from(resumes)
      .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
      .get();
  }

  return {
    get,

    list(userId: string): Resume[] {
      return db
        .select()
        .from(resumes)
        .where(eq(resumes.userId, userId))
        .orderBy(desc(resumes.updatedAt))
        .all();
    },

    create(userId: string, input: CreateResumeInput = {}): Resume {
      const values: NewResume = { userId, latexSource: input.latexSource ?? DEFAULT_RESUME_TEX };
      if (input.title !== undefined) values.title = input.title;
      if (input.templateId !== undefined) values.templateId = input.templateId;
      return db.insert(resumes).values(values).returning().get();
    },

    update(id: string, userId: string, patch: UpdateResumeInput): Resume | undefined {
      const existing = get(id, userId);
      if (!existing) return undefined;

      // Snapshot the previous source so edits are undoable.
      if (patch.latexSource !== undefined && patch.latexSource !== existing.latexSource) {
        db.insert(resumeVersions)
          .values({ resumeId: id, latexSource: existing.latexSource })
          .run();
      }

      const set: Partial<NewResume> = {};
      if (patch.title !== undefined) set.title = patch.title;
      if (patch.latexSource !== undefined) set.latexSource = patch.latexSource;
      if (patch.templateId !== undefined) set.templateId = patch.templateId;
      if (Object.keys(set).length === 0) return existing;

      return db
        .update(resumes)
        .set(set)
        .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
        .returning()
        .get();
    },

    remove(id: string, userId: string): boolean {
      return (
        db.delete(resumes).where(and(eq(resumes.id, id), eq(resumes.userId, userId))).run().changes >
        0
      );
    },

    listVersions(id: string, userId: string): ResumeVersion[] {
      // Ownership check first — never expose another user's history.
      if (!get(id, userId)) return [];
      return db
        .select()
        .from(resumeVersions)
        .where(eq(resumeVersions.resumeId, id))
        .orderBy(desc(resumeVersions.createdAt))
        .all();
    },
  };
}

export type ResumeRepository = ReturnType<typeof createResumeRepository>;
