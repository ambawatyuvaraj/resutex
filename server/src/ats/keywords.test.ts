import { describe, it, expect } from 'vitest';
import { extractKeywords, matchKeywords } from './keywords';

describe('extractKeywords', () => {
  it('pulls known skills from a job description and drops stopwords', () => {
    const kws = extractKeywords(
      'Backend Engineer with strong Kubernetes and Go experience building REST APIs',
    );
    expect(kws).toContain('kubernetes');
    expect(kws).toContain('go');
    expect(kws).not.toContain('with');
    expect(kws).not.toContain('and');
  });

  it('detects multi-word dictionary skills', () => {
    const kws = extractKeywords('We value machine learning and a solid CI/CD pipeline.');
    expect(kws).toContain('machine learning');
    expect(kws).toContain('ci/cd');
  });

  it('returns a bounded, lowercase, unique list', () => {
    const kws = extractKeywords(
      'Python python PYTHON Django Flask FastAPI Postgres Redis Docker Kubernetes ' +
        'AWS GCP Azure Terraform Kafka GraphQL React Vue Angular Svelte Go Rust Java',
    );
    expect(kws.length).toBeLessThanOrEqual(20);
    expect(new Set(kws).size).toBe(kws.length);
    expect(kws.every((k) => k === k.toLowerCase())).toBe(true);
  });

  it('returns an empty list for an empty job description', () => {
    expect(extractKeywords('   ')).toEqual([]);
  });
});

describe('matchKeywords', () => {
  it('matches present keywords case-insensitively and reports coverage', () => {
    const result = matchKeywords('Experienced in Kubernetes and Python.', [
      'kubernetes',
      'go',
      'python',
    ]);
    expect(result.matched).toEqual(expect.arrayContaining(['kubernetes', 'python']));
    expect(result.missing).toEqual(['go']);
    expect(result.coverage).toBeCloseTo(0.67, 1);
  });

  it('uses word boundaries so substrings do not match', () => {
    const result = matchKeywords('I love javascripting and gophers.', ['java', 'go']);
    expect(result.matched).toEqual([]);
    expect(result.missing).toEqual(expect.arrayContaining(['java', 'go']));
  });

  it('matches symbol-bearing keywords like c++ and ci/cd', () => {
    const result = matchKeywords('Shipped C++ services on a CI/CD pipeline.', ['c++', 'ci/cd']);
    expect(result.matched).toEqual(expect.arrayContaining(['c++', 'ci/cd']));
  });

  it('reports full coverage when there are no keywords', () => {
    expect(matchKeywords('anything', []).coverage).toBe(1);
  });
});
