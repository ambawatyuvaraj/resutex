import type {
  AtsCheck,
  AtsDimension,
  AtsResult,
  AtsStatus,
} from '@resutex/shared';
import { parseabilityChecks, contentChecks } from './analyzers';
import { extractKeywords, matchKeywords } from './keywords';

/**
 * Combine the deterministic analyzers into a single {@link AtsResult}.
 *
 * Scoring is a transparent weighted average of three 0–100 dimensions:
 *   - parseability — derived from {@link parseabilityChecks}
 *   - content      — derived from {@link contentChecks}
 *   - keywords     — coverage of job-description keywords (only with a JD)
 *
 * A dimension score is `100 *` the weighted fraction of its checks where
 * pass = 1, warn = 0.5 and fail = 0. The overall score is
 * `round( Σ(score · weight) / Σ(weight) )`.
 *
 * Weights — with a job description:    parseability 0.4, keywords 0.4, content 0.2
 *           without a job description:  parseability 0.6, content 0.4 (keywords omitted)
 */

const STATUS_VALUE: Record<AtsStatus, number> = { pass: 1, warn: 0.5, fail: 0 };

/**
 * Score a set of checks as a 0–100 integer (equal weight per check). A check's
 * graded `score` (0–100) is used when present — so percentage-based checks
 * contribute their real value — otherwise the status bucket (pass/warn/fail).
 */
function scoreChecks(checks: AtsCheck[]): number {
  if (checks.length === 0) return 0;
  const total = checks.reduce(
    (sum, c) => sum + (c.score != null ? c.score / 100 : STATUS_VALUE[c.status]),
    0,
  );
  return Math.round((total / checks.length) * 100);
}

/** Map keyword coverage to a single pass/warn/fail check. */
function coverageStatus(coverage: number): AtsStatus {
  if (coverage >= 0.7) return 'pass';
  if (coverage >= 0.4) return 'warn';
  return 'fail';
}

export interface AnalyzeAtsInput {
  text: string;
  jobDescription?: string;
}

export function analyzeAts(input: AnalyzeAtsInput): AtsResult {
  const { text } = input;
  const hasJobDescription = Boolean(input.jobDescription?.trim());

  const parseChecks = parseabilityChecks(text);
  const cChecks = contentChecks(text);

  const parseability: AtsDimension = {
    key: 'parseability',
    label: 'Parseability',
    score: scoreChecks(parseChecks),
    weight: hasJobDescription ? 0.4 : 0.6,
    checks: parseChecks,
  };

  const content: AtsDimension = {
    key: 'content',
    label: 'Content quality',
    score: scoreChecks(cChecks),
    weight: hasJobDescription ? 0.2 : 0.4,
    checks: cChecks,
  };

  const dimensions: AtsDimension[] = [parseability];
  let matchedKeywords: string[] = [];
  let missingKeywords: string[] = [];

  if (hasJobDescription) {
    const keywords = extractKeywords(input.jobDescription as string);
    const { matched, missing, coverage } = matchKeywords(text, keywords);
    matchedKeywords = matched;
    missingKeywords = missing;

    const status = coverageStatus(coverage);
    const pct = Math.round(coverage * 100);
    const coverageCheck: AtsCheck = {
      id: 'keyword-coverage',
      label: 'Keyword coverage',
      status,
      detail:
        keywords.length === 0
          ? 'No keywords could be extracted from the job description.'
          : `${matched.length} of ${keywords.length} job-description keywords (${pct}%) appear in the résumé.`,
    };

    dimensions.push({
      key: 'keywords',
      label: 'Keyword match',
      score: Math.round(coverage * 100),
      weight: 0.4,
      checks: [coverageCheck],
    });
  }

  dimensions.push(content);

  const weightSum = dimensions.reduce((sum, d) => sum + d.weight, 0);
  const overall =
    weightSum > 0
      ? Math.round(dimensions.reduce((sum, d) => sum + d.score * d.weight, 0) / weightSum)
      : 0;

  return { overall, dimensions, matchedKeywords, missingKeywords, hasJobDescription };
}
