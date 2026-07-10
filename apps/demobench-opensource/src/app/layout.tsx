import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Toaster } from 'sonner';
import { ThemeProvider } from '@demobench/ui';
import '@demobench/ui/globals.css';

import { AppSidebar } from '@/components/app-sidebar';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'DemoBench', template: '%s · DemoBench' },
  description: 'A self-hosted, one-shot AI model benchmark engine.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${mono.variable}`}>
      <body className="min-h-dvh bg-background font-sans">
        <ThemeProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
          >
            Skip to content
          </a>

          <div className="flex min-h-dvh flex-col lg:flex-row">
            <AppSidebar />
            <main id="main" className="min-w-0 flex-1">
              {children}
            </main>
          </div>

          <Toaster
            position="bottom-right"
            toastOptions={{ classNames: { toast: 'border border-border bg-card text-card-foreground' } }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
