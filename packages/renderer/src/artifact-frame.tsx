'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@demobench/utils';
import { ARTIFACT_SANDBOX_ATTR, withArtifactCSP } from './sandbox';

export interface ArtifactFrameProps {
  html: string;
  title: string;
  className?: string;
  /** Bump to force a remount, re-running the artifact from scratch. */
  reloadKey?: number;
  /** Defers rendering until the frame scrolls into view. */
  lazy?: boolean;
  onLoad?: () => void;
}

/**
 * Renders a model-generated HTML artifact inside a sandboxed iframe.
 *
 * `srcDoc` rather than a blob URL: a blob inherits the creating page's origin,
 * which would give the artifact a same-origin foothold if the sandbox were ever
 * relaxed. `srcDoc` with no `allow-same-origin` yields an opaque origin.
 */
export function ArtifactFrame({
  html,
  title,
  className,
  reloadKey = 0,
  lazy = false,
  onLoad,
}: ArtifactFrameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(!lazy);
  const [isLoaded, setIsLoaded] = useState(false);

  const document = useMemo(() => withArtifactCSP(html), [html]);

  useEffect(() => {
    if (!lazy || isVisible) return;
    const node = containerRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [lazy, isVisible]);

  // A new artifact or a manual reload should show the skeleton again.
  useEffect(() => setIsLoaded(false), [document, reloadKey]);

  return (
    <div ref={containerRef} className={cn('relative isolate overflow-hidden', className)}>
      {!isLoaded && (
        <div
          className="absolute inset-0 z-10 animate-pulse bg-muted"
          aria-hidden="true"
        />
      )}

      {isVisible && (
        <iframe
          key={reloadKey}
          srcDoc={document}
          title={title}
          sandbox={ARTIFACT_SANDBOX_ATTR}
          // Artifacts are untrusted; deny every powerful feature explicitly.
          allow="accelerometer 'none'; camera 'none'; geolocation 'none'; gyroscope 'none'; microphone 'none'; payment 'none'; usb 'none'"
          referrerPolicy="no-referrer"
          loading={lazy ? 'lazy' : 'eager'}
          className="h-full w-full border-0 bg-white"
          onLoad={() => {
            setIsLoaded(true);
            onLoad?.();
          }}
        />
      )}
    </div>
  );
}
