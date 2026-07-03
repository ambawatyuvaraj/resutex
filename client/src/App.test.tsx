import { render, screen } from '@testing-library/react';
import { vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App';
import { useUiStore } from './store/uiStore';
import { useAuthStore } from './store/authStore';

// CodeMirror and pdf.js are real-browser components, integration-tested via
// Playwright. In jsdom we mock them so the shell chrome can be unit-tested.
vi.mock('./editor/CodeMirrorEditor', () => ({ CodeMirrorEditor: () => <div data-testid="editor" /> }));
vi.mock('./preview/PdfPreview', () => ({ PdfPreview: () => <div data-testid="preview" /> }));
vi.mock('./hooks/useCompile', () => ({ useCompile: () => {} }));
vi.mock('./hooks/useAutosave', () => ({ useAutosave: () => {} }));

// Keep the real API surface but stub the session lookup so the auth gate opens.
vi.mock('./lib/api', async (orig) => ({
  ...(await orig<typeof import('./lib/api')>()),
  getMe: vi
    .fn()
    .mockResolvedValue({ id: 'u1', username: 'tester', email: 't@e.com', role: 'admin' }),
}));

function renderApp() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <App />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  // Already signed in for these shell tests.
  useAuthStore.setState({
    user: { id: 'u1', username: 'tester', email: 't@e.com', role: 'admin' },
    status: 'authed',
  });
  useUiStore.setState({
    view: 'editor',
    activeResumeId: 'r1',
    activeTitle: 'Untitled résumé',
    settingsOpen: false,
  });
});

describe('App shell (editor view)', () => {
  it('renders the ResuTeX wordmark and the editor file tab', () => {
    renderApp();
    expect(screen.getByText('ResuTeX')).toBeInTheDocument();
    expect(screen.getByText('main.tex')).toBeInTheDocument();
  });

  it('shows the preview pane and the collapsed AI dock', () => {
    renderApp();
    expect(screen.getByText('Preview')).toBeInTheDocument();
    expect(screen.getByText('Job Description & AI')).toBeInTheDocument();
  });

  it('renders the mocked editor and preview surfaces', () => {
    renderApp();
    expect(screen.getByTestId('editor')).toBeInTheDocument();
    expect(screen.getByTestId('preview')).toBeInTheDocument();
  });
});
