import { describe, it, expect } from 'vitest';
import type { ResumeJson } from '@resutex/shared';
import { latexEscape, renderResumeLatex } from './render';
import { compileLatex } from '../compile/latex';

const sample: ResumeJson = {
  contact: {
    name: 'Ada Lovelace',
    headline: 'Analytical Engineer',
    email: 'ada@example.com',
    phone: '(555) 010-2030',
    location: 'London, UK',
    links: [{ label: 'GitHub', url: 'github.com/ada' }],
  },
  summary: 'Pioneering programmer focused on algorithms & 100% correctness.',
  sections: [
    {
      title: 'Experience',
      kind: 'experience',
      text: undefined,
      items: [],
      entries: [
        {
          title: 'Lead Engineer',
          organization: 'Babbage & Co',
          location: 'London',
          startDate: '1843',
          endDate: 'Present',
          bullets: ['Improved throughput by 50% & reduced cost', 'Wrote the first algorithm'],
        },
      ],
      education: [],
    },
    {
      title: 'Education',
      kind: 'education',
      text: undefined,
      items: [],
      entries: [],
      education: [
        {
          degree: 'B.Sc. Mathematics',
          institution: 'University of London',
          location: 'London',
          startDate: '1840',
          endDate: '1843',
          details: ['Graduated with honors (top 5%)'],
        },
      ],
    },
    {
      title: 'Skills',
      kind: 'skills',
      text: undefined,
      items: ['Mathematics', 'Algorithms', 'C++'],
      entries: [],
      education: [],
    },
  ],
};

describe('latexEscape', () => {
  it('escapes LaTeX special characters', () => {
    const out = latexEscape('100% & <co>_x #1');
    expect(out).toContain('100\\%');
    expect(out).toContain('\\&');
    expect(out).toContain('\\_x');
    expect(out).toContain('\\#1');
    // No raw specials leak through.
    expect(out).not.toMatch(/(?<!\\)%/);
    expect(out).not.toMatch(/(?<!\\)&/);
    expect(out).not.toMatch(/(?<!\\)#/);
  });

  it('maps backslash, tilde and caret to control sequences', () => {
    expect(latexEscape('a\\b')).toBe('a\\textbackslash{}b');
    expect(latexEscape('a~b')).toBe('a\\textasciitilde{}b');
    expect(latexEscape('a^b')).toBe('a\\textasciicircum{}b');
  });

  it('escapes braces and dollar', () => {
    expect(latexEscape('{x}')).toBe('\\{x\\}');
    expect(latexEscape('$5')).toBe('\\$5');
  });
});

describe('renderResumeLatex', () => {
  it('contains the escaped name and a section heading', () => {
    const tex = renderResumeLatex(sample);
    expect(tex).toContain('Ada Lovelace');
    expect(tex).toContain('\\section');
    expect(tex).toContain('\\documentclass[10pt,letterpaper]{article}');
    // User text with a literal % gets escaped, not left raw.
    expect(tex).toContain('100\\%');
  });

  it('compiles with pdflatex', async () => {
    const result = await compileLatex({ source: renderResumeLatex(sample), engine: 'pdflatex' });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  }, 45000);

  it('groups "Category: value" skills instead of repeating the category', () => {
    const tex = renderResumeLatex({
      contact: { name: 'X', links: [] },
      sections: [
        {
          title: 'Skills',
          kind: 'skills',
          text: undefined,
          items: ['Cloud: AWS', 'Cloud: Azure', 'Lang: Go'],
          entries: [],
          education: [],
        },
      ],
    });
    expect(tex).toContain('AWS, Azure');
    expect(tex).not.toContain('Cloud: AWS, Cloud: Azure');
  });

  it('renders certifications carried as custom-section entries (never drops them)', () => {
    const tex = renderResumeLatex({
      contact: { name: 'X', links: [] },
      sections: [
        {
          title: 'Certifications',
          kind: 'custom',
          text: undefined,
          items: [],
          entries: [
            {
              title: 'AWS Certified Solutions Architect – Associate',
              organization: 'AWS',
              location: undefined,
              startDate: 'Oct 2021',
              endDate: 'Oct 2024',
              bullets: [],
            },
          ],
          education: [],
        },
      ],
    });
    expect(tex).toContain('\\section{Certifications}');
    expect(tex).toContain('AWS Certified Solutions Architect');
    expect(tex).toContain('Oct 2021 -- Oct 2024'); // dates kept, right-aligned via \entry
  });

  it('renders an org-less entry (cert with issuer in the title) on a single line', () => {
    const tex = renderResumeLatex({
      contact: { name: 'X', links: [] },
      sections: [
        {
          title: 'Certifications',
          kind: 'custom',
          text: undefined,
          items: [],
          entries: [
            {
              title: 'AWS Certified Developer – AWS',
              organization: undefined,
              location: undefined,
              startDate: 'May 2022',
              endDate: 'May 2025',
              bullets: [],
            },
          ],
          education: [],
        },
      ],
    });
    expect(tex).toContain('\\entryline{AWS Certified Developer'); // compact single line
    expect(tex).not.toContain('\\entry{AWS Certified Developer'); // not the two-line macro
  });

  it('renders a project on one line: bold name, italic tech (splitting a "Name | tech" title)', () => {
    const tex = renderResumeLatex({
      contact: { name: 'X', links: [] },
      sections: [
        {
          title: 'Projects',
          kind: 'projects',
          text: undefined,
          items: [],
          entries: [
            {
              title: 'LLM Inference Platform on AWS | Terraform, Ansible, k3s',
              organization: undefined,
              location: undefined,
              startDate: undefined,
              endDate: undefined,
              bullets: ['Deployed it'],
            },
          ],
          education: [],
        },
      ],
    });
    expect(tex).toContain('\\proj{'); // full-width single project line
    expect(tex).toContain('\\textbf{LLM Inference Platform on AWS}'); // name bold
    expect(tex).toContain('\\textit{Terraform, Ansible, k3s}'); // tech italic, NOT bold
    expect(tex).not.toContain('\\textbf{LLM Inference Platform on AWS | Terraform'); // not all-bold
  });

  it('uses the project layout for a "Projects" section even when kind is mislabeled', () => {
    const tex = renderResumeLatex({
      contact: { name: 'X', links: [] },
      sections: [
        {
          title: 'Projects',
          kind: 'experience', // extractor got the kind wrong
          text: undefined,
          items: [],
          entries: [
            {
              title: 'CI/CD Pipeline',
              organization: 'Jenkins, Docker',
              location: undefined,
              startDate: undefined,
              endDate: undefined,
              bullets: [],
            },
          ],
          education: [],
        },
      ],
    });
    expect(tex).toContain('\\textbf{CI/CD Pipeline}');
    expect(tex).toContain('\\textit{Jenkins, Docker}');
    expect(tex).not.toContain('\\entry{CI/CD Pipeline}'); // not the two-line experience layout
  });

  it('renders a custom section provided as plain items', () => {
    const tex = renderResumeLatex({
      contact: { name: 'X', links: [] },
      sections: [
        {
          title: 'Certifications',
          kind: 'custom',
          text: undefined,
          items: ['CKA — The Linux Foundation (Sep 2022 – Sep 2025)'],
          entries: [],
          education: [],
        },
      ],
    });
    expect(tex).toContain('CKA');
  });

  it('shows the scheme-less URL as the clickable link text (no https:// in the header)', () => {
    const tex = renderResumeLatex({
      contact: {
        name: 'X',
        email: 'me@example.com',
        links: [
          { label: 'linkedin.com/in/me', url: 'linkedin.com/in/me' },
          { label: 'GitHub', url: 'https://github.com/me' },
        ],
      },
      sections: [],
    });
    // Targets are scheme-qualified so the links resolve…
    expect(tex).toContain('\\href{mailto:me@example.com}');
    expect(tex).toContain('\\href{https://linkedin.com/in/me}'); // bare domain gets a scheme
    expect(tex).toContain('\\href{https://github.com/me}');
    // …but the VISIBLE text is the bare URL — no scheme, and not the short label.
    expect(tex).toContain('{\\textcolor{accent}{linkedin.com/in/me}}');
    expect(tex).toContain('{\\textcolor{accent}{github.com/me}}');
    expect(tex).not.toContain('{\\textcolor{accent}{GitHub}}');
    expect(tex).not.toMatch(/textcolor\{accent\}\{https:\/\//);
  });

  it('handles an arbitrary résumé shape (every kind, summary, links, special chars) and drops nothing', async () => {
    const kitchen: ResumeJson = {
      contact: {
        name: 'Jordan Q. Public',
        headline: 'Engineer & Researcher',
        email: 'jordan@x.io',
        phone: '+1 (555) 000-1234',
        location: 'Remote',
        links: [
          { label: 'site', url: 'https://jordan.dev' },
          { label: 'LinkedIn', url: 'linkedin.com/in/jordan' },
        ],
      },
      summary: 'Generalist with 50% breadth & 100% depth.',
      sections: [
        {
          title: 'Experience',
          kind: 'experience',
          text: undefined,
          items: [],
          education: [],
          entries: [
            {
              title: 'Staff Engineer',
              organization: 'Acme & Co',
              location: 'NYC',
              startDate: '2020',
              endDate: 'Present',
              bullets: ['Cut cost 30%', 'Led 6 people'],
            },
          ],
        },
        {
          title: 'Personal Projects',
          kind: 'projects',
          text: undefined,
          items: [],
          education: [],
          entries: [
            {
              title: 'Widget | Rust, WASM',
              organization: undefined,
              location: undefined,
              startDate: undefined,
              endDate: undefined,
              bullets: ['Open-sourced it'],
            },
          ],
        },
        {
          title: 'Education',
          kind: 'education',
          text: undefined,
          items: [],
          entries: [],
          education: [
            {
              degree: 'B.S. Computer Science',
              institution: 'MIT',
              location: 'MA',
              startDate: '2012',
              endDate: '2016',
              details: [],
            },
          ],
        },
        {
          title: 'Technical Skills',
          kind: 'skills',
          text: undefined,
          entries: [],
          education: [],
          items: ['Languages: Rust, Go', 'Cloud: AWS, GCP'],
        },
        {
          title: 'Certifications',
          kind: 'custom',
          text: undefined,
          items: [],
          education: [],
          entries: [
            {
              title: 'AWS Solutions Architect',
              organization: undefined,
              location: undefined,
              startDate: '2021',
              endDate: '2024',
              bullets: [],
            },
          ],
        },
        {
          title: 'Publications',
          kind: 'custom',
          text: undefined,
          entries: [],
          education: [],
          items: ['Paper on widgets (2023)', 'Survey of gadgets (2024)'],
        },
        {
          title: 'Languages',
          kind: 'custom',
          text: 'English (native), Spanish (fluent)',
          items: [],
          entries: [],
          education: [],
        },
      ],
    };
    const tex = renderResumeLatex(kitchen);
    for (const needle of [
      'Staff Engineer',
      'Widget',
      'Rust, WASM',
      'B.S. Computer Science',
      'Languages:',
      'AWS Solutions Architect',
      'Paper on widgets',
      'Spanish (fluent)',
    ]) {
      expect(tex).toContain(needle);
    }
    const result = await compileLatex({ source: tex, engine: 'pdflatex' });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  }, 45000);

  it('compiles a résumé with certifications and hyperlinks', async () => {
    const withCerts: ResumeJson = {
      contact: {
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        phone: '(555) 010-2030',
        links: [{ label: 'linkedin.com/in/ada', url: 'linkedin.com/in/ada' }],
      },
      sections: [
        {
          title: 'Certifications',
          kind: 'custom',
          text: undefined,
          items: [],
          entries: [
            {
              title: 'CKA',
              organization: 'The Linux Foundation',
              location: undefined,
              startDate: 'Sep 2022',
              endDate: 'Sep 2025',
              bullets: [],
            },
          ],
          education: [],
        },
      ],
    };
    const result = await compileLatex({ source: renderResumeLatex(withCerts), engine: 'pdflatex' });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  }, 45000);
});
