import { useEffect, useMemo, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

// Resolve the pdf.js worker through Vite so it is bundled and versioned.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

interface Props {
  data: Uint8Array | null;
  zoom: number;
}

export function PdfPreview({ data, zoom }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [numPages, setNumPages] = useState(0);
  const [baseWidth, setBaseWidth] = useState(540);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setBaseWidth(Math.max(280, Math.min(820, el.clientWidth - 80)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // slice() hands pdf.js its own copy so re-renders never hit a detached buffer.
  const file = useMemo(() => (data ? { data: data.slice() } : null), [data]);

  return (
    <div ref={containerRef} className="h-full overflow-auto px-10 py-8">
      {!file ? (
        <div className="grid h-full place-items-center text-sm text-ink-soft">
          Compiling your résumé…
        </div>
      ) : (
        <Document
          file={file}
          onLoadSuccess={({ numPages: n }) => setNumPages(n)}
          loading={
            <div className="grid h-full place-items-center text-sm text-ink-soft">Rendering…</div>
          }
          error={
            <div className="grid h-full place-items-center text-sm" style={{ color: 'var(--err)' }}>
              Could not render the PDF.
            </div>
          }
        >
          <div className="flex flex-col items-center gap-6">
            {Array.from({ length: numPages }, (_, i) => (
              <Page
                key={i}
                pageNumber={i + 1}
                width={baseWidth * zoom}
                renderAnnotationLayer={false}
                className="overflow-hidden rounded-sm bg-white shadow-[0_10px_40px_rgba(0,0,0,0.16)] ring-1 ring-black/5"
              />
            ))}
          </div>
        </Document>
      )}
    </div>
  );
}
