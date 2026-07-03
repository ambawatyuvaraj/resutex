import type { AtsCheck, AtsStatus } from '@resutex/shared';

/**
 * Deterministic résumé analyzers that operate on the EXTRACTED PDF TEXT — the
 * same flat text an ATS parses, not the LaTeX source. Each analyzer returns a
 * list of {@link AtsCheck} with a stable id, a human label, a pass/warn/fail
 * status and a sentence of detail explaining the verdict.
 */

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
/** Phone-ish: 7+ digits allowing spaces, dashes, dots, parens and a leading +. */
const PHONE_RE = /(?:\+?\d[\d\s().-]{6,}\d)/;

/** Section headings an ATS expects to recognize, matched per-line. */
const SECTION_HEADINGS = [
  'summary',
  'objective',
  'experience',
  'employment',
  'work history',
  'education',
  'skills',
  'projects',
  'certifications',
  'publications',
  'awards',
];

/** Strong, past-tense action verbs that lead a well-written résumé bullet. */
const ACTION_VERBS = new Set<string>([
  'led',
  'built',
  'designed',
  'developed',
  'created',
  'implemented',
  'launched',
  'shipped',
  'delivered',
  'managed',
  'owned',
  'drove',
  'improved',
  'increased',
  'reduced',
  'cut',
  'optimized',
  'automated',
  'migrated',
  'architected',
  'scaled',
  'mentored',
  'spearheaded',
  'established',
  'streamlined',
  'engineered',
  'deployed',
  'refactored',
  'integrated',
  'analyzed',
  'researched',
  'coordinated',
  'negotiated',
  'achieved',
  'generated',
  'grew',
  'saved',
  'eliminated',
  'accelerated',
]);

/** Lines that look like résumé bullets: a glyph/dash/asterisk lead, or itemized. */
const BULLET_RE = /^\s*(?:[•▪◦‣·*•-]|\d+[.)])\s+/;

function lines(text: string): string[] {
  return text.split(/\r?\n/);
}

function bulletLines(text: string): string[] {
  return lines(text).filter((l) => BULLET_RE.test(l));
}

function bulletBody(line: string): string {
  return line.replace(BULLET_RE, '').trim();
}

function countWords(text: string): number {
  const m = text.trim().match(/\S+/g);
  return m ? m.length : 0;
}

function check(
  id: string,
  label: string,
  status: AtsStatus,
  detail: string,
  score?: number,
): AtsCheck {
  return score != null ? { id, label, status, detail, score } : { id, label, status, detail };
}

/** Weak / filler phrases real recruiters and ATS-readability tools mark down. */
const WEAK_PHRASES: RegExp[] = [
  /responsible for/i,
  /duties included/i,
  /worked on/i,
  /helped (with|to|in)/i,
  /assisted (with|in)/i,
  /involved in/i,
  /tasked with/i,
  /team player/i,
  /hard.?working/i,
  /detail.?oriented/i,
  /results.?(driven|oriented)/i,
  /self.?(motivated|starter)/i,
  /go.?getter/i,
  /think outside the box/i,
  /synergy/i,
];

/**
 * Parseability: can an ATS reliably read structure out of the document?
 * Covers the text layer, recognizable sections, contact info, bullet usage and
 * overall length.
 */
export function parseabilityChecks(text: string): AtsCheck[] {
  const checks: AtsCheck[] = [];
  const trimmed = text.trim();

  // 1. Text layer — an image-only PDF yields little or no extractable text.
  if (trimmed.length > 50) {
    checks.push(
      check('has-text-layer', 'Selectable text', 'pass', 'The PDF has a readable text layer.'),
    );
  } else {
    checks.push(
      check(
        'has-text-layer',
        'Selectable text',
        'fail',
        'Little or no text could be extracted — the résumé may be an image or use unreadable fonts.',
      ),
    );
  }

  // 2. Recognized sections — pass if 2+ standard headings appear on their own.
  const found = SECTION_HEADINGS.filter((h) =>
    lines(text).some((l) => new RegExp(`^\\s*${h}\\b`, 'i').test(l.trim())),
  );
  if (found.length >= 2) {
    checks.push(
      check(
        'recognized-sections',
        'Standard sections',
        'pass',
        `Recognized ${found.length} standard sections (${found.slice(0, 4).join(', ')}).`,
      ),
    );
  } else if (found.length === 1) {
    checks.push(
      check(
        'recognized-sections',
        'Standard sections',
        'warn',
        `Only one standard section detected (${found[0]}). Add clear headings like Experience, Education and Skills.`,
      ),
    );
  } else {
    checks.push(
      check(
        'recognized-sections',
        'Standard sections',
        'fail',
        'No standard section headings detected. Use headings like Experience, Education and Skills.',
      ),
    );
  }

  // 3. Contact info — both email and phone is ideal.
  const hasEmail = EMAIL_RE.test(text);
  const hasPhone = PHONE_RE.test(text);
  if (hasEmail && hasPhone) {
    checks.push(
      check('contact-info', 'Contact details', 'pass', 'Found both an email address and a phone number.'),
    );
  } else if (hasEmail || hasPhone) {
    checks.push(
      check(
        'contact-info',
        'Contact details',
        'warn',
        `Found ${hasEmail ? 'an email but no phone number' : 'a phone number but no email'}. Include both.`,
      ),
    );
  } else {
    checks.push(
      check(
        'contact-info',
        'Contact details',
        'fail',
        'No email address or phone number found. Add contact details near the top.',
      ),
    );
  }

  // 4. Bullets — itemized achievements parse better than dense paragraphs.
  const bullets = bulletLines(text);
  if (bullets.length >= 3) {
    checks.push(
      check('bullets-used', 'Bullet points', 'pass', `Found ${bullets.length} bullet points.`),
    );
  } else if (bullets.length >= 1) {
    checks.push(
      check(
        'bullets-used',
        'Bullet points',
        'warn',
        `Only ${bullets.length} bullet point(s) detected. Break achievements into bullets.`,
      ),
    );
  } else {
    checks.push(
      check(
        'bullets-used',
        'Bullet points',
        'warn',
        'No bullet points detected. Use bullets to list achievements.',
      ),
    );
  }

  // 5. Length — 150–900 words is a healthy 1–2 page résumé.
  const words = countWords(text);
  if (words >= 150 && words <= 900) {
    checks.push(check('length', 'Length', 'pass', `${words} words — a healthy résumé length.`));
  } else if (words < 150) {
    const status: AtsStatus = words < 80 ? 'fail' : 'warn';
    checks.push(
      check('length', 'Length', status, `Only ${words} words — the résumé looks too short.`),
    );
  } else {
    checks.push(
      check('length', 'Length', 'warn', `${words} words — consider trimming to one or two pages.`),
    );
  }

  return checks;
}

/**
 * Content quality: do the bullets read like strong, quantified, third-person
 * achievements? These are signals recruiters look for once parsing succeeds.
 */
export function contentChecks(text: string): AtsCheck[] {
  const checks: AtsCheck[] = [];
  const bullets = bulletLines(text);

  // 1. Action verbs — graded by the share of bullets that open with a strong verb.
  if (bullets.length === 0) {
    checks.push(
      check(
        'action-verbs',
        'Action verbs',
        'warn',
        'No bullet points found to evaluate. Start each achievement with a strong verb.',
        50,
      ),
    );
  } else {
    const led = bullets.filter((b) => {
      const first = bulletBody(b).split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, '');
      return first ? ACTION_VERBS.has(first) : false;
    });
    const pct = Math.round((led.length / bullets.length) * 100);
    const status: AtsStatus = pct >= 80 ? 'pass' : pct >= 50 ? 'warn' : 'fail';
    const detail =
      status === 'pass'
        ? `${pct}% of bullets start with a strong action verb.`
        : `Only ${pct}% of bullets start with a strong action verb. Lead with verbs like "Led", "Built", "Reduced".`;
    checks.push(check('action-verbs', 'Action verbs', status, detail, pct));
  }

  // 2. Quantification — graded by the share of bullets with numbers/metrics.
  if (bullets.length === 0) {
    checks.push(
      check(
        'quantification',
        'Quantified impact',
        'warn',
        'No bullet points found to evaluate. Quantify achievements with numbers and percentages.',
        50,
      ),
    );
  } else {
    const quantified = bullets.filter((b) => /\d/.test(bulletBody(b)));
    const pct = Math.round((quantified.length / bullets.length) * 100);
    const status: AtsStatus = pct >= 60 ? 'pass' : pct >= 30 ? 'warn' : 'fail';
    const detail =
      status === 'pass'
        ? `${pct}% of bullets include numbers or metrics.`
        : `Only ${pct}% of bullets include numbers or metrics. Add measurable results like "cut latency 38%" or "led 5 engineers".`;
    checks.push(check('quantification', 'Quantified impact', status, detail, pct));
  }

  // 3. Strong language — weak/filler phrases drag a résumé down with recruiters.
  const weakHits = WEAK_PHRASES.filter((re) => re.test(text)).length;
  if (weakHits === 0) {
    checks.push(
      check('strong-language', 'Strong language', 'pass', 'No weak or filler phrases detected.', 100),
    );
  } else {
    checks.push(
      check(
        'strong-language',
        'Strong language',
        weakHits <= 2 ? 'warn' : 'fail',
        `Found ${weakHits} weak/filler phrase${weakHits === 1 ? '' : 's'} (e.g. "responsible for", "team player"). Replace with specific, active achievements.`,
        Math.max(0, 100 - weakHits * 25),
      ),
    );
  }

  // 4. First person — résumés conventionally omit "I", "me", "my".
  const firstPerson = /(^|\s)(i|me|my)(\s|$|[.,;])/i.test(` ${text} `);
  if (firstPerson) {
    checks.push(
      check(
        'no-first-person',
        'Third-person voice',
        'warn',
        'First-person pronouns ("I", "me", "my") found. Résumés conventionally omit them.',
      ),
    );
  } else {
    checks.push(
      check('no-first-person', 'Third-person voice', 'pass', 'No first-person pronouns detected.'),
    );
  }

  return checks;
}
