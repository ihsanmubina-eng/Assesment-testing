'use client';

import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { LogOut, Sigma } from 'lucide-react';
import type { SessionUser } from '@/lib/auth';

export function StudentHeader({
  user,
  classNameLabel,
}: {
  user: SessionUser;
  classNameLabel?: string | null;
}) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-light-outline bg-light-surface-card">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
        <Link href="/student/dashboard" className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-royal-blue text-white">
            <Sigma className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </div>
          <span className="truncate font-headline text-[15px] sm:text-[16px] font-semibold text-light-on-surface">
            AsesmenMTK
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="hidden text-right sm:block">
            <div className="text-[13px] font-medium text-light-on-surface">
              {user.name}
            </div>
            <div className="font-mono text-[11px] text-slate-muted tabular-nums">
              NIM {user.identityNumber}
              {classNameLabel ? ` · ${classNameLabel}` : ''}
            </div>
          </div>
          <span className="rounded bg-light-surface px-2 py-1 font-mono text-[11px] text-slate-muted tabular-nums sm:hidden">
            {user.identityNumber}
          </span>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: '/login' })}
            className="inline-flex h-9 items-center gap-1.5 sm:gap-2 rounded border border-light-outline bg-light-surface-card px-2.5 sm:px-3 text-[13px] font-medium text-light-on-surface-variant hover:bg-light-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
          >
            <LogOut className="h-4 w-4 text-slate-muted" strokeWidth={1.5} />
            <span>Keluar</span>
          </button>
        </div>
      </div>
    </header>
  );
}
