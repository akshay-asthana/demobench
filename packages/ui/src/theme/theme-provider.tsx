'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ComponentProps } from 'react';

/**
 * Two themes, dark by default.
 *
 * `enableSystem` is off deliberately: the toggle is a single button, and a
 * three-state preference behind a two-state control is a control that lies.
 * Someone who wants light picks light, and it stays light.
 *
 * `disableTransitionOnChange` prevents every themed property on the page from
 * animating at once during a swap, which reads as a flash rather than a
 * transition.
 */
export function ThemeProvider({ children, ...props }: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
