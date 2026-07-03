import { useState, type ReactNode } from 'react';
import {
  Settings,
  Moon,
  Command,
  RotateCw,
  ZoomIn,
  ZoomOut,
  AlertCircle,
  Loader2,
  LogIn,
} from 'lucide-react';
import type { CompileEngine } from '@resutex/shared';
import { SplitPane } from '../components/SplitPane';
import { useEditorStore } from '../store/editorStore';
import { useUiStore } from '../store/uiStore';
import { useAuthStore } from '../store/authStore';
import { useCompile } from '../hooks/useCompile';
import { useAutosave } from '../hooks/useAutosave';
import { useThemeStore } from '../store/themeStore';
import { CodeMirrorEditor } from '../editor/CodeMirrorEditor';
import { PdfPreview } from '../preview/PdfPreview';
import { AiDock } from '../editor/AiDock';
import { DiffReview } from '../editor/DiffReview';
import { AtsBadge } from '../ats/AtsBadge';
import { AtsPanel } from '../ats/AtsPanel';
import { ImportPdfButton } from '../components/ImportPdfButton';
import { UserMenu } from '../components/UserMenu';
import { DownloadMenu } from '../components/DownloadMenu';

function IconButton({
  children,
  label,
  onClick,
}: {
  children: ReactNode;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-md text-ink-soft transition-colors hover:bg-paper hover:text-ink"
    >
      {children}
    </button>
  );
}

function StatusPill() {
  const status = useEditorStore((s) => s.status);
  const errors = useEditorStore((s) => s.errors);
  const durationMs = useEditorStore((s) => s.durationMs);

  const base = 'inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1';
  if (status === 'compiling') {
    return (
      <span className={base} style={{ color: 'var(--ink-soft)' }}>
        <Loader2 className="size-3 animate-spin" /> Compiling…
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className={base} style={{ color: 'var(--err)' }}>
        <AlertCircle className="size-3" /> {errors.length} issue{errors.length === 1 ? '' : 's'}
      </span>
    );
  }
  if (status === 'ok') {
    return (
      <span
        className={base}
        style={{ color: 'var(--ink-soft)' }}
        title={durationMs ? `${durationMs} ms` : undefined}
      >
        <span className="size-1.5 rounded-full" style={{ background: 'var(--ok)' }} /> Compiled
      </span>
    );
  }
  return (
    <span className={base} style={{ color: 'var(--ink-soft)' }}>
      <span className="size-1.5 rounded-full" style={{ background: 'var(--ink-soft)' }} /> Idle
    </span>
  );
}

function TopBar() {
  const activeTitle = useUiStore((s) => s.activeTitle);
  const setTitle = useUiStore((s) => s.setTitle);
  const goToDashboard = useUiStore((s) => s.goToDashboard);
  const openSettings = useUiStore((s) => s.openSettings);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const toggleTheme = useThemeStore((s) => s.toggle);
  const isAuthed = useAuthStore((s) => s.status === 'authed');
  const goToSignIn = useAuthStore((s) => s.goToSignIn);
  const source = useEditorStore((s) => s.source);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-surface px-4">
      <div className="flex items-center gap-2.5">
        {isAuthed ? (
          <button
            type="button"
            onClick={goToDashboard}
            title="Back to your résumés"
            className="flex items-center gap-2 rounded-md px-1 py-1 transition-colors hover:bg-paper"
          >
            <span className="text-accent" aria-hidden="true">
              ◆
            </span>
            <span className="font-display text-lg leading-none tracking-tight">ResuTeX</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 px-1 py-1">
            <span className="text-accent" aria-hidden="true">
              ◆
            </span>
            <span className="font-display text-lg leading-none tracking-tight">ResuTeX</span>
          </div>
        )}
        <span className="h-4 w-px bg-line" aria-hidden="true" />
        <input
          value={activeTitle}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Résumé title"
          spellCheck={false}
          className="w-56 rounded-md bg-transparent px-1.5 py-1 text-sm text-ink-soft outline-none transition-colors hover:bg-paper focus:bg-paper focus:text-ink"
        />
      </div>
      <div className="flex items-center gap-2 text-sm">
        <ImportPdfButton />
        <StatusPill />
        <AtsBadge />
        <DownloadMenu
          title={activeTitle}
          getTex={() => useEditorStore.getState().source}
          getPdf={async () => useEditorStore.getState().pdfData}
        />
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-ink-soft transition-colors hover:bg-paper hover:text-ink"
        >
          <Command className="size-3.5" />
          <kbd className="font-mono text-xs">K</kbd>
        </button>
        <IconButton label="Settings" onClick={openSettings}>
          <Settings className="size-4" />
        </IconButton>
        <IconButton label="Toggle theme" onClick={toggleTheme}>
          <Moon className="size-4" />
        </IconButton>
        {isAuthed ? (
          <UserMenu />
        ) : (
          <button
            type="button"
            onClick={() => goToSignIn(source)}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
          >
            <LogIn className="size-3.5" /> Sign in to save
          </button>
        )}
      </div>
    </header>
  );
}

const ENGINES: CompileEngine[] = ['pdflatex', 'xelatex', 'latexmk'];

function EditorPanel() {
  const source = useEditorStore((s) => s.source);
  const setSource = useEditorStore((s) => s.setSource);
  const engine = useEditorStore((s) => s.engine);
  const setEngine = useEditorStore((s) => s.setEngine);
  const status = useEditorStore((s) => s.status);
  const errors = useEditorStore((s) => s.errors);

  return (
    <div className="flex h-full flex-col bg-paper">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-line px-3 text-xs text-ink-soft">
        <span className="font-mono">main.tex</span>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1">
            <span className="sr-only">Engine</span>
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value as CompileEngine)}
              className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-xs text-ink outline-none"
            >
              {ENGINES.map((eng) => (
                <option key={eng} value={eng}>
                  {eng}
                </option>
              ))}
            </select>
          </label>
          <RotateCw
            className={`size-3.5 ${status === 'compiling' ? 'animate-spin text-accent' : ''}`}
            aria-hidden="true"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1">
        <CodeMirrorEditor value={source} onChange={setSource} />
      </div>

      {status === 'error' && errors.length > 0 && (
        <div className="max-h-40 shrink-0 overflow-auto border-t border-line bg-surface px-3 py-2 font-mono text-xs">
          <div className="mb-1 font-semibold" style={{ color: 'var(--err)' }}>
            {errors.length} problem{errors.length === 1 ? '' : 's'}
          </div>
          <ul className="space-y-1">
            {errors.slice(0, 20).map((e, i) => (
              <li key={i} className="text-ink-soft">
                {e.line != null && <span style={{ color: 'var(--err)' }}>L{e.line} </span>}
                {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <AiDock />
    </div>
  );
}

function PreviewPanel() {
  const pdfData = useEditorStore((s) => s.pdfData);
  const pages = useEditorStore((s) => s.pages);
  const [zoom, setZoom] = useState(1);

  const clampZoom = (z: number) => Math.min(2, Math.max(0.5, Number(z.toFixed(2))));

  return (
    <div className="flex h-full flex-col bg-[oklch(94%_0.006_95)] dark:bg-[oklch(13%_0.006_75)]">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-line px-3 text-xs text-ink-soft">
        <span>Preview</span>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => clampZoom(z - 0.1))}>
              <ZoomOut className="size-3.5" />
            </button>
            <span className="w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => clampZoom(z + 0.1))}>
              <ZoomIn className="size-3.5" />
            </button>
          </div>
          <span className="tabular-nums">{pages ? `${pages} page${pages === 1 ? '' : 's'}` : '—'}</span>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <PdfPreview data={pdfData} zoom={zoom} />
      </div>
    </div>
  );
}

export function Shell() {
  useCompile();
  useAutosave();
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="min-h-0 flex-1">
        <SplitPane left={<EditorPanel />} right={<PreviewPanel />} />
      </div>
      <DiffReview />
      <AtsPanel />
    </div>
  );
}
