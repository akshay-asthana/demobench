'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@demobench/utils';

/**
 * A single light/dark switch. Dark is the default.
 *
 * Reads `resolvedTheme` rather than `theme`: with `enableSystem` off the two
 * agree, but the resolved value stays correct if a stored `system` preference
 * survives from an earlier visit.
 *
 * The server cannot know the theme, so before mount the button renders without
 * an icon. Rendering one early would either flash the wrong glyph or throw a
 * hydration mismatch; an empty box of the same size does neither.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const isDark = resolvedTheme !== 'light';
  const next = isDark ? 'light' : 'dark';

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={mounted ? `Switch to ${next} theme` : 'Switch theme'}
      title={mounted ? `Switch to ${next} theme` : undefined}
      className={cn(
        'flex size-8 items-center justify-center rounded-full border border-border',
        'text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground',
        className,
      )}
    >
      {mounted &&
        (isDark ? (
          <Sun className="size-4" aria-hidden="true" />
        ) : (
          <Moon className="size-4" aria-hidden="true" />
        ))}
    </button>
  );
}
