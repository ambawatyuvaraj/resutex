import { describe, it, expect } from 'vitest';
import type { AtsDimension } from '@resutex/shared';
import { analyzeAts } from './index';

const RESUME = `Jane Doe
jane.doe@email.com | (555) 010-2030 | Berlin, DE

Summary
Backend engineer with 6+ years building reliable services.

Experience
Senior Backend Engineer, Acme Corp                         2022 - Present
- Cut p99 latency 38% by resharding the write path and adding read replicas.
- Led the migration of 40 services to a typed gRPC contract on Kubernetes.
- Built an event pipeline processing 2 billion events per day in Go.

Education
B.Sc. Computer Science, TU Munich                          2015 - 2019

Skills
Go, TypeScript, PostgreSQL, Kafka, Kubernetes, gRPC.`;

function dim(dims: AtsDimension[], key: string): AtsDimension {
  const d = dims.find((x) => x.key === key);
  if (!d) throw new Error(`missing dimension ${key}`);
  return d;
}

describe('analyzeAts', () => {
  it('scores against a job description with three dimensions', () => {
    const result = analyzeAts({
      text: RESUME,
      jobDescription: 'Backend engineer with Go, Kubernetes, PostgreSQL, Rust and Elasticsearch.',
    });

    expect(result.hasJobDescription).toBe(true);
    expect(result.dimensions).toHaveLength(3);
    expect(result.overall).toBeGreaterThan(0);
    expect(result.overall).toBeLessThanOrEqual(100);

    // present skills are matched, absent ones surface as missing
    expect(result.matchedKeywords.length).toBeGreaterThan(0);
    expect(result.matchedKeywords).toEqual(expect.arrayContaining(['go', 'kubernetes']));
    expect(result.missingKeywords).toEqual(expect.arrayContaining(['rust', 'elasticsearch']));

    // dimensions carry the documented weights
    expect(dim(result.dimensions, 'parseability').weight).toBeCloseTo(0.4, 5);
    expect(dim(result.dimensions, 'keywords').weight).toBeCloseTo(0.4, 5);
    expect(dim(result.dimensions, 'content').weight).toBeCloseTo(0.2, 5);

    // every dimension score is a 0–100 integer
    for (const d of result.dimensions) {
      expect(Number.isInteger(d.score)).toBe(true);
      expect(d.score).toBeGreaterThanOrEqual(0);
      expect(d.score).toBeLessThanOrEqual(100);
    }
  });

  it('omits keyword scoring without a job description', () => {
    const result = analyzeAts({ text: RESUME });

    expect(result.hasJobDescription).toBe(false);
    expect(result.dimensions).toHaveLength(2);
    expect(result.dimensions.map((d) => d.key)).toEqual(['parseability', 'content']);
    expect(dim(result.dimensions, 'parseability').weight).toBeCloseTo(0.6, 5);
    expect(dim(result.dimensions, 'content').weight).toBeCloseTo(0.4, 5);
    expect(result.matchedKeywords).toEqual([]);
    expect(result.missingKeywords).toEqual([]);
    expect(result.overall).toBeGreaterThan(0);
    expect(result.overall).toBeLessThanOrEqual(100);
  });

  it('treats a blank job description as having none', () => {
    const result = analyzeAts({ text: RESUME, jobDescription: '   ' });
    expect(result.hasJobDescription).toBe(false);
    expect(result.dimensions).toHaveLength(2);
  });

  it('surfaces a keyword-coverage check inside the keywords dimension', () => {
    const result = analyzeAts({ text: RESUME, jobDescription: 'Go and Kubernetes engineer.' });
    const keywords = dim(result.dimensions, 'keywords');
    expect(keywords.checks.some((c) => c.id === 'keyword-coverage')).toBe(true);
  });
});
