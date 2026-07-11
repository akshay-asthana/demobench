'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@demobench/utils';
import { ArtifactFrame } from './artifact-frame';

export interface ArtifactViewerProps {
  html: string;
  title: string;
  className?: string;
  /** Defers rendering until the frame scrolls into view. */
  lazy?: boolean;
  /** Bump to force a remount, re-running the artifact from scratch. */
  reloadKey?: number;
}

/**
 * An artifact with a way out of its box.
 *
 * Model artifacts are laid out for a real viewport, and every place DemoBench
 * shows one is not that: a 420px run column, a 4:3 card. A responsive artifact
 * collapses to its mobile breakpoint, and a fixed-width one is simply cropped —
 * so the grid is a fair way to *compare* artifacts and a bad way to *see* one.
 * This adds the missing affordance without changing how the grid renders.
 *
 * The expanded view remounts the iframe at viewport size rather than CSS-scaling
 * the small one. Scaling would show the artifact as it laid itself out for 420px
 * and then magnify that, which is a picture of the wrong layout. A remount hands
 * the document the width it was written for and lets it lay out again.
 */
export function ArtifactViewer({ html, title, className, lazy, reloadKey }: ArtifactViewerProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={cn('group/artifact relative isolate', className)}>
      <ArtifactFrame
        html={html}
        title={title}
        {...(lazy ? { lazy } : {})}
        {...(reloadKey !== undefined ? { reloadKey } : {})}
        className="h-full w-full"
      />

      <button
        type="button"
        onClick={() => setExpanded(true)}
        aria-label={`Expand ${title} to full screen`}
        title="Expand to full screen"
        // Always reachable by keyboard; only fades in on hover for the mouse, so
        // it never sits on top of the artifact it is meant to reveal.
        className="absolute right-2 top-2 z-20 inline-flex size-7 items-center justify-center rounded-md border border-border bg-background/80 text-muted-foreground opacity-0 backdrop-blur transition-opacity hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/artifact:opacity-100"
      >
        <MaximizeIcon />
      </button>

      {expanded && (
        <ArtifactOverlay html={html} title={title} onClose={() => setExpanded(false)} />
      )}
    </div>
  );
}

/**
 * The expanded view.
 *
 * Rendered through a portal to `document.body`: every call site is inside a
 * card with `overflow-hidden` and its own stacking context, and a `fixed`
 * element inside one of those is clipped by it. The portal is the only way out.
 *
 * The native Fullscreen API is attempted on top of the overlay, which is what
 * gets rid of the browser chrome. It is best-effort — it throws when the call is
 * not user-activated and is unavailable in some embedded webviews — and the
 * overlay already covers the viewport either way, so a rejection changes nothing
 * the user can see.
 */
function ArtifactOverlay({
  html,
  title,
  onClose,
}: {
  html: string;
  title: string;
  onClose: () => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const close = useCallback(() => {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!mounted) return;

    const node = overlayRef.current;
    void node?.requestFullscreen?.().catch(() => {});
    closeRef.current?.focus();

    // Escape while in native fullscreen is swallowed by the browser, which exits
    // fullscreen without telling React — so the overlay must also close on the
    // resulting `fullscreenchange`, or it would be left behind as a fixed layer
    // covering the page with no visible way out.
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('keydown', onKeyDown);

    // The page behind must not scroll while a full-viewport overlay is open.
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflow;
    };
  }, [mounted, close, onClose]);

  if (!mounted) return null;

  return createPortal(
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${title}, full screen`}
      className="fixed inset-0 z-[100] flex flex-col bg-background"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2">
        <h2 className="truncate text-sm font-medium">{title}</h2>
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CloseIcon />
          Close
          <kbd className="ml-1 rounded border border-border px-1 font-mono text-[10px]">Esc</kbd>
        </button>
      </header>

      {/* A fresh ArtifactFrame, not the grid's: the document lays out again at
          the real viewport width instead of being magnified from 420px. */}
      <div className="min-h-0 flex-1">
        <ArtifactFrame html={html} title={title} className="h-full w-full" />
      </div>
    </div>,
    document.body,
  );
}

/* Inlined rather than imported from lucide-react: @demobench/renderer is
   consumed by the open-source app too, and this is its only icon need. */

function MaximizeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-3.5"
      aria-hidden="true"
    >
      <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-3"
      aria-hidden="true"
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}
