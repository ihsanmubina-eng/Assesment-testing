import Link from 'next/link';
import { ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getStaffShellCounts } from '@/lib/staff-shell-data';
import { formatDateTimeId, formatScore } from '@/lib/utils';
import { StaffShell } from '@/components/layout/StaffShell';

export const dynamic = 'force-dynamic';

export default async function EssayGradingQueuePage() {
  const sessionUser = await requireRole(['admin', 'teacher']);

  const [waitingAttempts, recentGradedEssay, shellCounts] = await Promise.all([
    prisma.examAttempt.findMany({
      where: { status: 'waiting_grading' },
      include: {
        user: { include: { academicClass: true } },
        exam: {
          include: {
            period: true,
            questions: { where: { type: 'essay' }, select: { id: true } },
          },
        },
        answers: {
          where: { question: { type: 'essay' } },
          select: { earnedScore: true },
        },
      },
      orderBy: { submittedAt: 'asc' },
    }),
    prisma.examAttempt.findMany({
      where: {
        status: 'graded',
        exam: { questions: { some: { type: 'essay' } } },
      },
      include: {
        user: { include: { academicClass: true } },
        exam: { include: { period: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 6,
    }),
    getStaffShellCounts(),
  ]);

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={waitingAttempts.length}
      lockedCount={shellCounts.lockedCount}
      activeMonitorExamId={shellCounts.activeMonitorExamId}
      title="Antrean Koreksi Essay"
      subtitle="Penilaian uraian manual dan finalisasi rilis rapor kompetensi"
    >
      <div className="flex flex-col gap-6">
        <section className="rounded-md border border-light-outline bg-light-surface-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline px-4 py-4 sm:px-6">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Menunggu Koreksi Dosen
            </h2>
            <span className="rounded-full bg-soft-amber px-2.5 py-0.5 font-mono text-[12px] font-semibold text-on-soft-amber tabular-nums">
              {waitingAttempts.length} peserta
            </span>
          </div>

          {waitingAttempts.length === 0 ? (
            <div className="p-8 text-center text-[14px] text-slate-muted">
              Seluruh jawaban Essay telah selesai dikoreksi dan difinalisasi.
            </div>
          ) : (
            <div className="divide-y divide-light-outline">
              {waitingAttempts.map((att) => {
                const totalEssays = att.exam.questions.length;
                const scoredEssays = att.answers.filter(
                  (a) => a.earnedScore !== null && a.earnedScore !== undefined
                ).length;

                return (
                  <div
                    key={att.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-headline text-[15px] font-semibold text-light-on-surface">
                          {att.user.name}
                        </span>
                        <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                          NIM {att.user.identityNumber} ·{' '}
                          {att.user.academicClass?.name ?? '—'}
                        </span>
                      </div>
                      <div className="mt-1 text-[13px] text-slate-muted">
                        {att.exam.title} · Dikumpulkan{' '}
                        {formatDateTimeId(att.submittedAt)}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4">
                      <div className="text-left sm:text-right font-mono text-[12px] tabular-nums">
                        <div className="inline-flex items-center gap-1 text-amber font-medium">
                          <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>
                            {scoredEssays}/{totalEssays} Essay dinilai
                          </span>
                        </div>
                        <div className="text-slate-muted">
                          Skor PG: {formatScore(att.totalEarnedScore)} poin
                        </div>
                      </div>

                      <Link
                        href={`/teacher/grading/${att.id}`}
                        className="inline-flex min-h-[40px] w-full sm:w-auto items-center justify-center gap-1.5 rounded bg-royal-blue px-4 py-2 text-[13px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
                      >
                        <span>Buka Ruang Koreksi</span>
                        <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recently Finalized */}
        <section className="rounded-md border border-light-outline bg-light-surface-card">
          <div className="border-b border-light-outline px-4 py-4 sm:px-6">
            <h2 className="font-headline text-[15px] font-semibold text-light-on-surface">
              Selesai Dikoreksi Terakhir (Dapat Ditinjau / Override)
            </h2>
          </div>

          <div className="divide-y divide-light-outline">
            {recentGradedEssay.map((att) => (
              <div
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 text-[13px]"
              >
                <div>
                  <span className="font-medium text-light-on-surface">
                    {att.user.name}
                  </span>
                  <span className="ml-2 font-mono text-[12px] text-slate-muted">
                    ({att.user.identityNumber}) · {att.exam.title}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald tabular-nums">
                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                    {formatScore(att.finalPercentage)}%
                  </span>
                  <Link
                    href={`/teacher/grading/${att.id}`}
                    className="rounded border border-light-outline bg-light-surface px-3 py-1 text-[12px] font-medium text-light-on-surface hover:bg-light-surface-variant"
                  >
                    Tinjau Koreksi
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </StaffShell>
  );
}
