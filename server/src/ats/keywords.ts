/**
 * Deterministic keyword extraction + matching for ATS scoring.
 *
 * No AI and no network: a job description is reduced to a bounded set of
 * normalized keywords by (a) spotting known skills from a curated dictionary
 * and (b) ranking the remaining notable tokens by frequency. Matching against
 * the résumé text is case-insensitive and word-boundary aware so substrings
 * ("java" inside "javascripting") and symbol-bearing skills ("c++", "ci/cd")
 * behave the way a recruiter would expect.
 */

/** Maximum number of keywords surfaced from a single job description. */
const MAX_KEYWORDS = 20;

/**
 * Curated skills. Dictionary hits always win and may be short (e.g. "go", "r").
 * Multi-word and symbol-bearing entries are matched against the raw text with
 * word boundaries, so they survive even though tokenization would split them.
 */
export const SKILL_DICTIONARY: readonly string[] = [
  // Languages
  'javascript',
  'typescript',
  'python',
  'java',
  'kotlin',
  'go',
  'golang',
  'rust',
  'ruby',
  'php',
  'swift',
  'scala',
  'c++',
  'c#',
  'objective-c',
  'perl',
  'r',
  'matlab',
  'dart',
  'elixir',
  'powershell',
  'shell',
  'sql',
  'bash',
  'html',
  'css',
  // Frameworks / libraries
  'react',
  'vue',
  'angular',
  'svelte',
  'next.js',
  'node.js',
  'express',
  'fastify',
  'django',
  'flask',
  'fastapi',
  'spring',
  'rails',
  'graphql',
  'rest api',
  'grpc',
  'tailwind',
  '.net',
  'asp.net',
  'spring boot',
  'laravel',
  'nestjs',
  'pytorch',
  'tensorflow',
  'keras',
  'scikit-learn',
  'pandas',
  'numpy',
  // Data / infra
  'postgresql',
  'postgres',
  'mysql',
  'mongodb',
  'redis',
  'kafka',
  'rabbitmq',
  'elasticsearch',
  'snowflake',
  'spark',
  'hadoop',
  'airflow',
  'cassandra',
  'dynamodb',
  'oracle',
  'bigquery',
  'redshift',
  'databricks',
  'dbt',
  // Cloud / devops
  'aws',
  'gcp',
  'azure',
  'docker',
  'kubernetes',
  'terraform',
  'ansible',
  'jenkins',
  'ci/cd',
  'linux',
  'nginx',
  'prometheus',
  'grafana',
  'serverless',
  'lambda',
  'helm',
  'argocd',
  'github actions',
  'gitlab ci',
  'circleci',
  'datadog',
  'splunk',
  'istio',
  'openshift',
  'vault',
  // Concepts / practices
  'microservices',
  'machine learning',
  'deep learning',
  'data science',
  'agile',
  'scrum',
  'tdd',
  'devops',
  'mlops',
  'observability',
  'distributed systems',
  'system design',
  'event-driven',
  'oauth',
  'rest',
  'etl',
  'nlp',
  'llm',
  'a/b testing',
  'ci',
  'cd',
  // Tools
  'git',
  'jira',
  'figma',
  'postman',
  'tableau',
  'power bi',
  'looker',
  // Professional skills
  'project management',
  'product management',
  'stakeholder management',
  'communication',
  'leadership',
  'mentoring',
  'collaboration',
];

/** Common words that carry no signal and must never become keywords. */
const STOPWORDS = new Set<string>([
  'the',
  'and',
  'for',
  'are',
  'but',
  'not',
  'you',
  'our',
  'your',
  'with',
  'will',
  'have',
  'has',
  'had',
  'this',
  'that',
  'these',
  'those',
  'they',
  'them',
  'their',
  'from',
  'into',
  'out',
  'about',
  'who',
  'what',
  'when',
  'where',
  'why',
  'how',
  'all',
  'any',
  'can',
  'should',
  'would',
  'could',
  'may',
  'might',
  'must',
  'each',
  'other',
  'some',
  'such',
  'than',
  'then',
  'too',
  'very',
  'just',
  'over',
  'under',
  'work',
  'working',
  'experience',
  'experienced',
  'years',
  'year',
  'team',
  'teams',
  'role',
  'building',
  'build',
  'strong',
  'using',
  'use',
  'including',
  'across',
  'within',
  'engineer',
  'engineering',
  'developer',
  'development',
  'skills',
  'ability',
  'required',
  'requirements',
  'responsibilities',
  'plus',
  'preferred',
  'nice',
  'must-have',
  // Job-description boilerplate that is not a real skill keyword.
  'senior',
  'junior',
  'lead',
  'principal',
  'staff',
  'level',
  'entry',
  'company',
  'candidate',
  'candidates',
  'ideal',
  'looking',
  'join',
  'opportunity',
  'position',
  'job',
  'hiring',
  'platform',
  'solution',
  'solutions',
  'scalable',
  'scale',
  'robust',
  'modern',
  'environment',
  'environments',
  'help',
  'helps',
  'helping',
  'make',
  'ensure',
  'support',
  'deliver',
  'knowledge',
  'understanding',
  'familiarity',
  'proficiency',
  'proficient',
  'expertise',
  'passion',
  'passionate',
  'great',
  'good',
  'best',
  'world',
  'class',
  'quality',
  'new',
  'well',
  'also',
  'etc',
  'months',
  'remote',
  'hybrid',
  'onsite',
  'benefits',
  'salary',
]);

/** Escape a string so it can be embedded literally inside a RegExp. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build a case-insensitive, word-boundary matcher for a keyword.
 *
 * `\b` only fires next to a word character, so for symbol-bearing keywords like
 * "c++" or "ci/cd" we anchor on a non-word char / string edge instead. That
 * keeps "go" from matching "gopher" while still finding "c++" in "C++ services".
 */
function keywordPattern(keyword: string): RegExp {
  const escaped = escapeRegExp(keyword);
  const left = /\w/.test(keyword[0] ?? '') ? '\\b' : '(?<![\\w+#/])';
  const right = /\w/.test(keyword[keyword.length - 1] ?? '') ? '\\b' : '(?![\\w+#/])';
  return new RegExp(`${left}${escaped}${right}`, 'i');
}

/**
 * Extract up to ~20 normalized, unique keywords from a job description.
 * Dictionary skills present in the text are listed first (highest signal),
 * then frequency-ranked notable tokens fill the remaining slots.
 */
export function extractKeywords(jobDescription: string): string[] {
  const text = jobDescription ?? '';
  if (!text.trim()) return [];

  const keywords: string[] = [];
  const seen = new Set<string>();

  const add = (raw: string): void => {
    const kw = raw.toLowerCase();
    if (!kw || seen.has(kw)) return;
    seen.add(kw);
    keywords.push(kw);
  };

  // (a) Dictionary skills present in the text always win.
  for (const skill of SKILL_DICTIONARY) {
    if (keywordPattern(skill).test(text)) add(skill);
  }

  // (b) Frequency-rank the remaining notable tokens.
  const counts = new Map<string, number>();
  for (const token of text.toLowerCase().split(/[^a-z0-9+#]+/)) {
    if (token.length < 3) continue; // dictionary already captured short acronyms
    if (STOPWORDS.has(token)) continue;
    if (seen.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }

  const ranked = [...counts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0].localeCompare(b[0]); // stable, deterministic tie-break
  });

  for (const [token] of ranked) {
    if (keywords.length >= MAX_KEYWORDS) break;
    add(token);
  }

  return keywords.slice(0, MAX_KEYWORDS);
}

export interface KeywordMatch {
  matched: string[];
  missing: string[];
  /** matched / total, or 1 when there are no keywords to match. */
  coverage: number;
}

/**
 * Match keywords against résumé text, case-insensitively and on word
 * boundaries. Multi-word phrases and symbol-bearing skills are handled by the
 * shared `keywordPattern` matcher.
 */
export function matchKeywords(resumeText: string, keywords: string[]): KeywordMatch {
  if (keywords.length === 0) {
    return { matched: [], missing: [], coverage: 1 };
  }

  const matched: string[] = [];
  const missing: string[] = [];
  for (const keyword of keywords) {
    if (keywordPattern(keyword).test(resumeText)) matched.push(keyword);
    else missing.push(keyword);
  }

  return { matched, missing, coverage: matched.length / keywords.length };
}
