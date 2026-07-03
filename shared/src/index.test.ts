import { describe, it, expect } from 'vitest';
import { ResumeJsonSchema, CompileRequestSchema } from './index';

describe('ResumeJsonSchema', () => {
  it('parses a minimal résumé and applies array defaults', () => {
    const parsed = ResumeJsonSchema.parse({
      contact: { name: 'Ada Lovelace', email: 'ada@example.com' },
      sections: [
        {
          title: 'Experience',
          kind: 'experience',
          entries: [{ title: 'Analytical Engineer', bullets: ['Wrote the first algorithm'] }],
        },
      ],
    });

    expect(parsed.contact.name).toBe('Ada Lovelace');
    expect(parsed.contact.links).toEqual([]);
    expect(parsed.sections[0].entries[0].bullets).toEqual(['Wrote the first algorithm']);
  });

  it('rejects a résumé with no contact name', () => {
    expect(() => ResumeJsonSchema.parse({ contact: { email: 'x@y.z' } })).toThrow();
  });
});

describe('CompileRequestSchema', () => {
  it('defaults the engine to latexmk', () => {
    const parsed = CompileRequestSchema.parse({ source: '\\documentclass{article}' });
    expect(parsed.engine).toBe('latexmk');
  });
});
