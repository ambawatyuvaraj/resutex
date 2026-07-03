import { describe, it, expect } from 'vitest';
import type { AtsCheck } from '@resutex/shared';
import { parseabilityChecks, contentChecks } from './analyzers';

const GOOD_RESUME = `Jane Doe
jane.doe@email.com | (555) 010-2030 | Berlin, DE

Summary
Backend engineer with 6+ years building reliable services.

Experience
Senior Backend Engineer, Acme Corp                         2022 - Present
- Cut p99 latency 38% by resharding the write path and adding read replicas.
- Led the migration of 40 services to a typed gRPC contract.
- Built an event pipeline processing 2 billion events per day.

Education
B.Sc. Computer Science, TU Munich                          2015 - 2019

Skills
Go, TypeScript, PostgreSQL, Kafka, Kubernetes, gRPC, AWS, Terraform.`;

const SPARSE_RESUME = 'John Smith resume looking for a job';

function byId(checks: AtsCheck[], id: string): AtsCheck {
  const check = checks.find((c) => c.id === id);
  if (!check) throw new Error(`missing check ${id}`);
  return check;
}

describe('parseabilityChecks', () => {
  it('passes the core checks for a well-formed résumé', () => {
    const checks = parseabilityChecks(GOOD_RESUME);
    expect(byId(checks, 'has-text-layer').status).toBe('pass');
    expect(byId(checks, 'recognized-sections').status).toBe('pass');
    expect(byId(checks, 'contact-info').status).toBe('pass');
    expect(byId(checks, 'bullets-used').status).toBe('pass');
    // every check carries a human-readable detail
    expect(checks.every((c) => c.detail.length > 0)).toBe(true);
  });

  it('flags a sparse document with warnings/failures', () => {
    const checks = parseabilityChecks(SPARSE_RESUME);
    expect(byId(checks, 'recognized-sections').status).not.toBe('pass');
    expect(byId(checks, 'contact-info').status).toBe('fail');
    const length = byId(checks, 'length');
    expect(length.status).not.toBe('pass');
  });

  it('warns when only one of email/phone is present', () => {
    const checks = parseabilityChecks('Summary\nReach me at jane.doe@email.com\nExperience\nStuff');
    expect(byId(checks, 'contact-info').status).toBe('warn');
  });
});

describe('contentChecks', () => {
  it('passes for quantified, action-led bullets in the third person', () => {
    const checks = contentChecks(GOOD_RESUME);
    expect(byId(checks, 'action-verbs').status).toBe('pass');
    expect(byId(checks, 'quantification').status).toBe('pass');
    expect(byId(checks, 'no-first-person').status).toBe('pass');
  });

  it('flags first-person pronouns', () => {
    const checks = contentChecks('Experience\n- I built things and my team helped me ship.');
    expect(byId(checks, 'no-first-person').status).toBe('warn');
  });

  it('warns when bullets lack numbers', () => {
    const checks = contentChecks(
      'Experience\n- Worked on stuff\n- Helped with things\n- Did some tasks',
    );
    expect(byId(checks, 'quantification').status).not.toBe('pass');
  });

  it('grades action-verbs and quantification by their real percentage (not a bucketed 100)', () => {
    // 4 bullets: 2 open with a strong verb (Built, Led), 2 contain numbers (2M, 5).
    const resume = `Experience
- Built a service handling 2M requests
- Led a team of 5 engineers
- Collaborated on various initiatives
- Contributed to several efforts`;
    const checks = contentChecks(resume);
    const verbs = byId(checks, 'action-verbs');
    const quant = byId(checks, 'quantification');

    expect(verbs.score).toBe(50);
    expect(quant.score).toBe(50);
    // 50% is honestly a "warn", never a full pass.
    expect(verbs.status).toBe('warn');
    expect(quant.status).toBe('warn');
  });

  it('flags weak / filler phrases', () => {
    const checks = contentChecks(
      'Experience\n- Responsible for various duties\n- Team player who worked on things',
    );
    const lang = byId(checks, 'strong-language');
    expect(lang.status).not.toBe('pass');
    expect(lang.score).toBeLessThan(100);
  });
});
