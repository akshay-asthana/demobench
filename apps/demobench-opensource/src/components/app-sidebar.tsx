'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Code2, FileText, History, LayoutDashboard, Settings } from 'lucide-react';
import { ThemeToggle } from '@demobench/ui';
import { cn } from '@demobench/utils';

const NAV = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/prompts', label: 'Prompts', icon: FileText, exact: false },
  { href: '/runs', label: 'Runs', icon: History, exact: false },
  { href: '/settings', label: 'Settings', icon: Settings, exact: false },
] as const;

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="shrink-0 border-b border-border lg:sticky lg:top-0 lg:h-dvh lg:w-56 lg:border-b-0 lg:border-r">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2 px-4 py-4">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <Code2 className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>DemoBench</span>
          </Link>
          <ThemeToggle className="lg:hidden" />
        </div>

        <nav aria-label="Primary" className="flex-1 px-2">
          <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {NAV.map(({ href, label, icon: Icon, exact }) => {
              const active = exact ? pathname === href : pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors',
                      active
                        ? 'bg-primary/10 font-medium text-primary'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="hidden items-center justify-between px-4 py-4 lg:flex">
          <span className="text-xs text-muted-foreground">Local</span>
          <ThemeToggle />
        </div>
      </div>
    </aside>
  );
}
