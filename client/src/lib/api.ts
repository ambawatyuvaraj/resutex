import type {
  CompileEngine,
  CompileLogEntry,
  PublicSettings,
  AppSettings,
  TailorRequest,
  TailorResponse,
  AtsRequest,
  AtsResult,
  ImportPdfResponse,
  ImportMode,
  PublicUser,
  SignupRequest,
  SigninRequest,
} from '@resutex/shared';

export interface CompileResponse {
  ok: boolean;
  errors: CompileLogEntry[];
  warnings: CompileLogEntry[];
  pages: number | null;
  durationMs: number;
  cached: boolean;
  /** base64-encoded PDF, or null if none was produced. */
  pdf: string | null;
  log: string;
}

/** Compile LaTeX source on the server and return the PDF + diagnostics. */
export async function compileResume(
  source: string,
  engine: CompileEngine,
  signal?: AbortSignal,
): Promise<CompileResponse> {
  const res = await fetch('/api/compile', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ source, engine }),
    signal,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Compile request failed: ${res.status}`);
  }
  return (await res.json()) as CompileResponse;
}

/** Decode a base64 string into raw bytes (for handing a PDF to pdf.js). */
export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/* ------------------------------- Résumés ------------------------------- */

export interface ResumeSummary {
  id: string;
  title: string;
  templateId: string;
  latexSource: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResumePatch {
  title?: string;
  latexSource?: string;
  templateId?: string;
}

async function asJson<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return (await res.json()) as T;
}

export async function listResumes(): Promise<ResumeSummary[]> {
  return asJson(await fetch('/api/resumes'));
}

export async function createResume(input: ResumePatch = {}): Promise<ResumeSummary> {
  return asJson(
    await fetch('/api/resumes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    }),
  );
}

export async function updateResume(id: string, patch: ResumePatch): Promise<ResumeSummary> {
  return asJson(
    await fetch(`/api/resumes/${id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    }),
  );
}

export async function deleteResume(id: string): Promise<void> {
  const res = await fetch(`/api/resumes/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
}

/* ------------------------------- Settings ------------------------------- */

export async function getSettings(): Promise<PublicSettings> {
  return asJson(await fetch('/api/settings'));
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<PublicSettings> {
  return asJson(
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    }),
  );
}

export interface TestProviderResult {
  ok: boolean;
  label?: string;
  reply?: string;
  error?: string;
}

/** Live-test a provider config (admin). Sends the form values; the server merges
 *  them over saved settings, so a saved key needn't be re-entered just to test. */
export async function testProvider(input: {
  provider: string;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}): Promise<TestProviderResult> {
  const res = await fetch('/api/settings/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: body.error ?? `Request failed: ${res.status}` };
  }
  return (await res.json()) as TestProviderResult;
}

/* ------------------------------- AI tailoring ------------------------------- */

export async function tailorResume(req: TailorRequest): Promise<TailorResponse> {
  const res = await fetch('/api/ai/tailor', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Request failed: ${res.status}`);
  }
  return (await res.json()) as TailorResponse;
}

/* --------------------------------- ATS --------------------------------- */

export async function analyzeAts(req: AtsRequest): Promise<AtsResult> {
  return asJson(
    await fetch('/api/ats/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(req),
    }),
  );
}

/* ----------------------------- PDF import ----------------------------- */

export async function importPdf(
  file: File,
  mode: ImportMode = 'faithful',
): Promise<ImportPdfResponse> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`/api/ai/import-pdf?mode=${mode}`, { method: 'POST', body: form });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Request failed: ${res.status}`);
  }
  return (await res.json()) as ImportPdfResponse;
}

/* ------------------------------- Auth -------------------------------- */

async function authError(res: Response): Promise<never> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  throw new Error(body.error ?? `Request failed: ${res.status}`);
}

/** Current user, or null if not signed in. */
export async function getMe(): Promise<PublicUser | null> {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  if (!res.ok) return null;
  const body = (await res.json()) as { user: PublicUser | null };
  return body.user;
}

export async function signUp(input: SignupRequest): Promise<PublicUser> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) return authError(res);
  return ((await res.json()) as { user: PublicUser }).user;
}

export async function signIn(input: SigninRequest): Promise<PublicUser> {
  const res = await fetch('/api/auth/signin', {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) return authError(res);
  return ((await res.json()) as { user: PublicUser }).user;
}

export async function signOut(): Promise<void> {
  await fetch('/api/auth/signout', { method: 'POST', credentials: 'include' });
}
