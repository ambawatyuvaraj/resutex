/** Browser download helpers for résumé export (PDF + LaTeX source). */

/** Turn a résumé title into a safe file stem, e.g. "Jane Doe — CV" → "Jane_Doe_CV". */
export function fileStem(title: string): string {
  const cleaned = (title || 'resume')
    .trim()
    .replace(/[^\w.-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'resume';
}

/** Trigger a browser "save as" of the given bytes/string. */
function save(filename: string, data: BlobPart, mime: string): void {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Download the LaTeX source as `<title>.tex`. */
export function downloadLatex(title: string, source: string): void {
  save(`${fileStem(title)}.tex`, source, 'application/x-tex');
}

/** Download compiled PDF bytes as `<title>.pdf`. */
export function downloadPdfBytes(title: string, bytes: Uint8Array): void {
  save(`${fileStem(title)}.pdf`, bytes as BlobPart, 'application/pdf');
}
