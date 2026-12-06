'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CheckSquare,
  Database,
  LogOut,
  Menu,
  Radio,
  Sigma,
  X,
} from 'lucide-react';
import type { SessionUser } from '@/lib/auth';
import { cn } from '@/lib/utils';

interface StaffShellProps {
  user: SessionUser;
  pendingGradingCount?: number;
  lockedCount?: number;
  activeMonitorExamId?: number | null;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function StaffShell({
  user,
  pendingGradingCount = 0,
  lockedCount = 0,
  activeMonitorExamId = null,
  title,
  subtitle,
  actions,
  children,
}: StaffShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const navItems = [
    {
      label: 'Beranda & Analitik',
      href: '/dashboard',
      icon: BarChart3,
      active:
        pathname === '/dashboard' || pathname.startsWith('/teacher/students'),
    },
    {
      label: 'Paket Ujian & Soal',
      href: '/teacher/exams',
      icon: BookOpen,
      active:
        (pathname.startsWith('/teacher/exams') && !pathname.includes('/monitor')) ||
        pathname.startsWith('/teacher/questions'),
    },
    ...(activeMonitorExamId
      ? [
          {
            label: 'Monitoring Live',
            href: `/teacher/exams/${activeMonitorExamId}/monitor`,
            icon: Radio,
            active: pathname.includes('/monitor'),
            badge: lockedCount > 0 ? String(lockedCount) : undefined,
            badgeTone: 'rose' as const,
          },
        ]
      : []),
    {
      label: 'Koreksi Essay',
      href: '/teacher/grading',
      icon: CheckSquare,
      active: pathname.startsWith('/teacher/grading'),
      badge: pendingGradingCount > 0 ? String(pendingGradingCount) : undefined,
      badgeTone: 'amber' as const,
    },
    ...(user.role === 'admin'
      ? [
          {
            label: 'Data Master',
            href: '/admin/master-data',
            icon: Database,
            active: pathname.startsWith('/admin/master-data'),
          },
        ]
      : []),
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="flex items-center gap-2.5 px-2 py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-royal-blue text-white">
            <Sigma className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </div>
          <div>
            <div className="font-headline text-[16px] font-semibold leading-none text-light-on-surface">
              AsesmenMTK
            </div>
            <div className="mt-1 font-mono text-[11px] text-slate-muted">
              {user.role === 'admin' ? 'Admin Akademik' : 'Dosen Pengampu'}
            </div>
          </div>
        </div>

        <div className="mt-6">
          <div className="mb-2 px-2 text-[12px] font-medium text-slate-muted">
            Menu Utama
          </div>
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'flex min-h-[42px] lg:min-h-[36px] items-center justify-between rounded px-2.5 text-[14px] transition-colors duration-state-change',
                    item.active
                      ? 'bg-soft-blue font-medium text-on-soft-blue'
                      : 'text-light-on-surface-variant hover:bg-light-surface-variant hover:text-light-on-surface'
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="flex w-4 items-center justify-center">
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          item.active ? 'text-royal-blue' : 'text-slate-muted'
                        )}
                        strokeWidth={1.5}
                      />
                    </span>
                    <span>{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums',
                        item.badgeTone === 'rose'
                          ? 'bg-soft-rose text-on-soft-rose'
                          : 'bg-soft-amber text-on-soft-amber'
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="border-t border-light-outline pt-4">
        <div className="px-2">
          <div className="truncate text-[13px] font-medium text-light-on-surface">
            {user.name}
          </div>
          <div className="truncate font-mono text-[12px] text-slate-muted">
            {user.identityNumber}
          </div>
        </div>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: '/login' })}
          className="mt-3 flex h-9 w-full items-center gap-2.5 rounded px-2.5 text-[13px] text-light-on-surface-variant hover:bg-light-surface-variant hover:text-rose transition-colors duration-state-change"
        >
          <span className="flex w-4 items-center justify-center">
            <LogOut className="h-4 w-4" strokeWidth={1.5} />
          </span>
          <span>Keluar Sesi</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-light-surface lg:flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 border-r border-light-outline bg-light-surface-card lg:fixed lg:inset-y-0 lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-[82vw] max-w-[280px] overflow-y-auto border-r border-light-outline bg-light-surface-card">
            <button
              type="button"
              aria-label="Tutup navigasi"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded text-slate-muted hover:bg-light-surface-variant"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="min-w-0 flex-1 lg:pl-64">
        <header className="no-print sticky top-0 z-30 border-b border-light-outline bg-light-surface-card">
          <div className="mx-auto flex min-h-[60px] sm:min-h-[64px] max-w-[1440px] flex-wrap items-center justify-between gap-2.5 sm:gap-3 px-3 py-2.5 sm:px-6 sm:py-3 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                aria-label="Buka menu"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-light-outline text-light-on-surface hover:bg-light-surface-variant lg:hidden"
              >
                <Menu className="h-[18px] w-[18px]" strokeWidth={1.5} />
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="truncate font-headline text-[17px] sm:text-[20px] font-semibold leading-snug sm:leading-7 text-light-on-surface">
                  {title}
                </h1>
                {subtitle && (
                  <p className="truncate text-[12px] sm:text-[13px] text-slate-muted">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            {actions && (
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                {actions}
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
