import {
  useCallback,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

interface SplitPaneProps {
  left: ReactNode;
  right: ReactNode;
  /** Initial width of the left pane, in percent. */
  initial?: number;
  /** Minimum width of either pane, in percent. */
  min?: number;
}

/** A draggable, keyboard-resizable horizontal split (the Overleaf-style code/preview divider). */
export function SplitPane({ left, right, initial = 50, min = 28 }: SplitPaneProps) {
  const [pct, setPct] = useState(initial);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const clamp = useCallback((p: number) => Math.min(100 - min, Math.max(min, p)), [min]);

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragging.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setPct(clamp(((e.clientX - rect.left) / rect.width) * 100));
    },
    [clamp],
  );

  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowLeft') setPct((p) => clamp(p - 2));
      else if (e.key === 'ArrowRight') setPct((p) => clamp(p + 2));
    },
    [clamp],
  );

  return (
    <div ref={containerRef} className="flex h-full w-full">
      <div className="h-full min-w-0" style={{ width: `${pct}%` }}>
        {left}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-valuenow={Math.round(pct)}
        tabIndex={0}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => {
          dragging.current = false;
          e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onKeyDown={onKeyDown}
        className="w-1 shrink-0 cursor-col-resize touch-none bg-line outline-none transition-colors hover:bg-accent focus-visible:bg-accent"
      />
      <div className="h-full min-w-0" style={{ width: `${100 - pct}%` }}>
        {right}
      </div>
    </div>
  );
}
