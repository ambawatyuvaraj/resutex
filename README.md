# ◆ ResuTeX

**The résumé editor that thinks in LaTeX.** A focused, Overleaf-style editor with a live PDF preview — import any résumé, tailor it to a job with AI, and check your real ATS score, all in clean, exportable LaTeX.

<p align="center">
  <img src="docs/screenshots/landing.png" alt="ResuTeX landing page" width="100%">
</p>

## Features

- **Live LaTeX → PDF** — type on the left, watch it compile on the right, sub-second.
- **Import anything** — drop in a PDF or LaTeX résumé and either keep its exact design (**Faithful**) or rebuild it in a clean, ATS-friendly template (**Clean**).
- **Tailor with AI** — paste a job description and get a truthful, high-impact rewrite, reviewed before it's applied.
- **Real-world ATS score** — graded parseability, keyword coverage, and content quality with concrete fixes.
- **Bring your own AI, free** — 9 cloud providers (Groq, Gemini, OpenAI, Claude, DeepSeek, Mistral, OpenRouter, Cerebras, NVIDIA) **or a local model** via Ollama / LM Studio — no rate limits. Set an ordered fallback chain so it never goes down.
- **Use it as a guest** or sign in to save history. Résumés are strictly isolated per user.

<p align="center">
  <img src="docs/screenshots/editor.png" alt="ResuTeX editor with live preview" width="100%">
</p>

## Tech stack

| | |
|---|---|
| **Client** | React 19 · Vite · Tailwind v4 · Zustand · TanStack Query · CodeMirror 6 · react-pdf |
| **Server** | Fastify · Drizzle ORM + SQLite · Zod · scrypt auth (httpOnly cookies) |
| **Engine** | System LaTeX (`pdflatex`/`xelatex`/`latexmk`) · Poppler (`pdftotext`/`pdftoppm`) |
| **AI** | One OpenAI-compatible adapter → 9 cloud providers + local (Ollama/LM Studio) |
| **Tests** | Vitest (server + client) · Playwright E2E |

## Prerequisites

- **Node ≥ 22**
- A **LaTeX** distribution on `PATH` (`pdflatex`, `xelatex`, `latexmk`) — e.g. TeX Live
- **Poppler** utils (`pdftotext`, `pdftoppm`, `pdfinfo`) for PDF import

```bash
# Fedora
sudo dnf install texlive-scheme-medium poppler-utils
# Debian/Ubuntu
sudo apt install texlive-latex-extra latexmk poppler-utils
```

## Getting started

```bash
npm install

# Development (hot reload) → http://localhost:5173
npm run dev

# Production (hardened build: minified, CSP, single origin) → http://localhost:5179
npm run build && npm start
```

The **first account created becomes the admin** (who manages AI provider keys). Everything else — editing, import, ATS, download — works as a guest with no account.

## Using AI

Open **Settings** (admin) → pick a provider, paste a free API key **or** choose **Local model** and point it at Ollama:

```bash
# Run a capable model locally — no keys, no limits, fully private
ollama pull qwen3:8b        # ~5 GB, fits an 8 GB GPU
# Settings → Local model → URL http://localhost:11434/v1 → Model qwen3:8b
```

Set a **fallback order** (e.g. `local → gemini → nvidia`) and the app tries each in turn — so stopping your local model seamlessly falls back to the cloud. Keys are stored server-side, admin-only, and never exposed to the client.

## Tests

```bash
npm test          # Vitest (server + client)
npm run test:e2e  # Playwright end-to-end
```

## License

MIT
