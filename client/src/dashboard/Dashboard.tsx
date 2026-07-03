import { Plus, FileText, Trash2, Loader2, Settings, Moon } from 'lucide-react';
import { useResumes, useCreateResume, useDeleteResume } from '../hooks/useResumes';
import { useUiStore } from '../store/uiStore';
import { useThemeStore } from '../store/themeStore';
import { UserMenu } from '../components/UserMenu';
import { DownloadMenu } from '../components/DownloadMenu';
import { compileResume, base64ToBytes, type ResumeSummary } from '../lib/api';

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return '';
  }
}

function ResumeCard({
  resume,
  onOpen,
  onDelete,
}: {
  resume: ResumeSummary;
  onOpen: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="group relative rounded-xl border border-line bg-surface transition-all hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-[0_12px_30px_rgba(0,0,0,0.08)]">
      <button type="button" onClick={onOpen} className="block w-full rounded-xl p-5 text-left">
        <div className="mb-8 flex size-9 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <FileText className="size-4.5" />
        </div>
        <h3 className="truncate font-display text-lg tracking-tight">{resume.title}</h3>
        <p className="mt-1 text-xs text-ink-soft">Edited {formatDate(resume.updatedAt)}</p>
      </button>
      <div className="absolute right-2 top-2 flex items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <DownloadMenu
          variant="icon"
          title={resume.title}
          getTex={() => resume.latexSource}
          getPdf={async () => {
            const res = await compileResume(resume.latexSource, 'pdflatex');
            return res.pdf ? base64ToBytes(res.pdf) : null;
          }}
        />
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete ${resume.title}`}
          className="grid size-7 place-items-center rounded-md text-ink-soft transition-colors hover:bg-paper hover:text-ink"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

export function Dashboard() {
  const { data: resumes, isLoading, isError } = useResumes();
  const create = useCreateResume();
  const del = useDeleteResume();
  const openResume = useUiStore((s) => s.openResume);
  const openSettings = useUiStore((s) => s.openSettings);
  const toggleTheme = useThemeStore((s) => s.toggle);

  const handleNew = async () => {
    const created = await create.mutateAsync({});
    openResume(created);
  };

  return (
    <div className="min-h-full bg-paper">
      <header className="flex h-12 items-center justify-between border-b border-line bg-surface px-4">
        <div className="flex items-center">
          <span className="text-accent" aria-hidden="true">
            ◆
          </span>
          <span className="ml-2 font-display text-lg leading-none tracking-tight">ResuTeX</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Toggle theme"
            onClick={toggleTheme}
            className="grid size-8 place-items-center rounded-md text-ink-soft transition-colors hover:bg-paper hover:text-ink"
          >
            <Moon className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Settings"
            onClick={openSettings}
            className="grid size-8 place-items-center rounded-md text-ink-soft transition-colors hover:bg-paper hover:text-ink"
          >
            <Settings className="size-4" />
          </button>
          <UserMenu />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-8 py-12">
        <div className="mb-8">
          <h1 className="font-display text-4xl tracking-tight">Your résumés</h1>
          <p className="mt-1.5 text-ink-soft">Craft, tailor to a job, and export — all in LaTeX.</p>
        </div>

        {isError && (
          <p className="mb-6 text-sm" style={{ color: 'var(--err)' }}>
            Couldn’t load your résumés. Is the server running?
          </p>
        )}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            onClick={handleNew}
            disabled={create.isPending}
            className="flex min-h-[148px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line text-ink-soft transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
          >
            {create.isPending ? <Loader2 className="size-6 animate-spin" /> : <Plus className="size-6" />}
            <span className="text-sm font-medium">New résumé</span>
          </button>

          {isLoading
            ? Array.from({ length: 2 }, (_, i) => (
                <div key={i} className="min-h-[148px] animate-pulse rounded-xl border border-line bg-surface" />
              ))
            : resumes?.map((resume) => (
                <ResumeCard
                  key={resume.id}
                  resume={resume}
                  onOpen={() => openResume(resume)}
                  onDelete={() => del.mutate(resume.id)}
                />
              ))}
        </div>
      </main>
    </div>
  );
}
