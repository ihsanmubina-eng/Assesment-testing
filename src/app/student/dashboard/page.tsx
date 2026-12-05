import Link from 'next/link';
import {
  ArrowRight,
  Clock,
  FileBarChart2,
  Lock,
  Play,
  RotateCcw,
} from 'lucide-react';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { syncExamAndAttemptLifecycles } from '@/lib/exam-engine';
import { computeRemainingSeconds } from '@/lib/formulas';
import { formatCountdown, formatDateTimeId, formatScore } from '@/lib/utils';
import { StudentHeader } from '@/components/layout/StudentHeader';

export const dynamic = 'force-dynamic';

export default async function StudentDashboardPage() {
  const sessionUser = await requireRole(['student']);
  await syncExamAndAttemptLifecycles();

  const dbUser = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    include: { department: true, academicClass: true },
  });

  const activeExams = dbUser?.academicClassId
    ? await prisma.exam.findMany({
        where: {
          status: { in: ['ongoing', 'published'] },
          targetClasses: {
            some: { academicClassId: dbUser.academicClassId },
          },
        },
        include: {
          period: true,
          questions: { select: { id: true, type: true } },
          attempts: {
            where: { userId: sessionUser.id },
          },
        },
        orderBy: { startAt: 'asc' },
      })
    : [];

  const historyAttempts = await prisma.examAttempt.findMany({
    where: {
      userId: sessionUser.id,
      status: { in: ['waiting_grading', 'graded'] },
    },
    include: {
      exam: { include: { period: true } },
    },
    orderBy: { submittedAt: 'desc' },
  });

  const uncompletedActiveExams = activeExams.filter((exam) => {
    const att = exam.attempts[0];
    return !att || att.status === 'in_progress' || att.status === 'locked';
  });

  return (
    <div className="min-h-screen bg-light-surface">
      <StudentHeader
        user={sessionUser}
        classNameLabel={dbUser?.academicClass?.name}
      />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 flex flex-col gap-8">
        {/* Identity Summary */}
        <section className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline pb-5">
          <div>
            <h1 className="font-headline text-[24px] font-semibold text-light-on-surface">
              Beranda Asesmen Mahasiswa
            </h1>
            <p className="mt-1 text-[14px] text-slate-muted">
              {dbUser?.name} · NIM{' '}
              <span className="font-mono tabular-nums">{dbUser?.identityNumber}</span>
              {dbUser?.academicClass ? ` · Kelas ${dbUser.academicClass.name}` : ''}
              {dbUser?.department ? ` (${dbUser.department.name})` : ''}
            </p>
          </div>
          {historyAttempts.some((a) => a.status === 'graded') && (
            <Link
              href={`/student/reports/${
                historyAttempts.find((a) => a.status === 'graded')!.id
              }`}
              className="inline-flex min-h-[42px] items-center gap-2 rounded border border-light-outline bg-light-surface-card px-4 py-2 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
            >
              <FileBarChart2 className="h-4 w-4 text-royal-blue" strokeWidth={1.5} />
              <span>Buka Rapor Kompetensi Terakhir</span>
            </Link>
          )}
        </section>

        {/* Active Exams Section */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Sesi Ujian Aktif Kelas Anda
            </h2>
            <span className="font-mono text-[12px] text-slate-muted tabular-nums">
              {uncompletedActiveExams.length} sesi tersedia
            </span>
          </div>

          {uncompletedActiveExams.length === 0 ? (
            <div className="rounded-md border border-light-outline bg-light-surface-card p-6 text-[14px] text-slate-muted">
              Tidak ada sesi ujian aktif yang perlu dikerjakan saat ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {uncompletedActiveExams.map((exam) => {
                const attempt = exam.attempts[0];
                const pgCount = exam.questions.filter((q) => q.type === 'pg').length;
                const essayCount = exam.questions.filter((q) => q.type === 'essay').length;
                const remaining = attempt
                  ? computeRemainingSeconds(attempt.endsAt)
                  : exam.durationMinutes * 60;

                const isInProgress = attempt?.status === 'in_progress';
                const isLocked = attempt?.status === 'locked';

                return (
                  <div
                    key={exam.id}
                    className="flex flex-col justify-between rounded-md border border-light-outline bg-light-surface-card p-5 sm:p-6"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        {isLocked ? (
                          <span className="rounded-full bg-soft-rose px-2.5 py-1 text-[12px] font-medium text-on-soft-rose">
                            Sesi Terkunci ({attempt.violationCount}/{exam.maxViolations} Strike)
                          </span>
                        ) : isInProgress ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-amber px-2.5 py-1 text-[12px] font-medium text-on-soft-amber">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber" />
                            Sedang Berlangsung
                          </span>
                        ) : (
                          <span className="rounded-full bg-soft-blue px-2.5 py-1 text-[12px] font-medium text-on-soft-blue">
                            Sesi Siap Dimulai
                          </span>
                        )}
                        <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                          Periode {exam.period.year}
                        </span>
                      </div>

                      <h3 className="mt-3 font-headline text-[18px] font-semibold text-light-on-surface">
                        {exam.title}
                      </h3>
                      {exam.description && (
                        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-muted line-clamp-2">
                          {exam.description}
                        </p>
                      )}

                      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-light-outline pt-4">
                        <div className="rounded bg-light-surface p-2.5">
                          <div className="text-[11px] text-slate-muted">Jumlah Soal</div>
                          <div className="mt-0.5 font-headline text-[14px] font-semibold text-light-on-surface tabular-nums">
                            {exam.questions.length} Soal
                          </div>
                          <div className="text-[11px] text-slate-muted tabular-nums">
                            {pgCount} PG{essayCount > 0 ? `, ${essayCount} Essay` : ' (Full PG)'}
                          </div>
                        </div>
                        <div className="rounded bg-light-surface p-2.5">
                          <div className="text-[11px] text-slate-muted">
                            {attempt ? 'Sisa Waktu' : 'Durasi'}
                          </div>
                          <div className="mt-0.5 font-headline text-[14px] font-semibold text-light-on-surface tabular-nums">
                            {attempt
                              ? formatCountdown(remaining)
                              : `${exam.durationMinutes} Menit`}
                          </div>
                          <div className="text-[11px] text-slate-muted">Otoritas server</div>
                        </div>
                        <div className="rounded bg-light-surface p-2.5">
                          <div className="text-[11px] text-slate-muted">Syarat Lulus</div>
                          <div className="mt-0.5 font-headline text-[14px] font-semibold text-light-on-surface tabular-nums">
                            KKM {exam.passingGrade}
                          </div>
                          <div className="text-[11px] text-slate-muted tabular-nums">
                            Maks {exam.maxViolations}x strike
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5">
                      {isLocked ? (
                        <Link
                          href={`/student/attempts/${attempt.id}`}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded border border-rose/30 bg-soft-rose px-4 py-2.5 text-[14px] font-medium text-on-soft-rose hover:bg-rose/15 transition-colors duration-state-change"
                        >
                          <Lock className="h-4 w-4" strokeWidth={1.5} />
                          <span>Buka Status Kunci Sesi</span>
                        </Link>
                      ) : isInProgress ? (
                        <Link
                          href={`/student/attempts/${attempt.id}`}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded bg-royal-blue px-4 py-2.5 text-[14px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
                        >
                          <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
                          <span>
                            Lanjutkan Ujian ({formatCountdown(remaining)})
                          </span>
                        </Link>
                      ) : (
                        <Link
                          href={`/student/exams/${exam.id}/waiting`}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded bg-royal-blue px-4 py-2.5 text-[14px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
                        >
                          <Play className="h-4 w-4" strokeWidth={1.5} />
                          <span>Mulai Ujian</span>
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Assessment History */}
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
            Riwayat Asesmen &amp; Rapor Kompetensi
          </h2>

          {historyAttempts.length === 0 ? (
            <div className="rounded-md border border-light-outline bg-light-surface-card p-6 text-[14px] text-slate-muted">
              Belum ada riwayat ujian yang telah dikumpulkan.
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-light-outline bg-light-surface-card">
              <div className="divide-y divide-light-outline">
                {historyAttempts.map((att) => {
                  const isWaiting = att.status === 'waiting_grading';
                  return (
                    <div
                      key={att.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                            Tahun {att.exam.period.year}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-[12px] text-slate-muted">
                            Dikumpulkan {formatDateTimeId(att.submittedAt)}
                          </span>
                        </div>
                        <div className="mt-1 font-headline text-[15px] font-semibold text-light-on-surface">
                          {att.exam.title}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {isWaiting ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-amber px-3 py-1 text-[12px] font-medium text-on-soft-amber">
                            <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Menunggu Koreksi Guru
                          </span>
                        ) : (
                          <>
                            <div className="text-right">
                              <div className="font-headline text-[18px] font-semibold text-light-on-surface tabular-nums">
                                {formatScore(att.finalPercentage)}%
                              </div>
                              <div className="font-mono text-[11px] text-slate-muted tabular-nums">
                                KKM {att.exam.passingGrade}%
                              </div>
                            </div>
                            <span
                              className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${
                                att.isPassed
                                  ? 'bg-soft-emerald text-on-soft-emerald'
                                  : 'bg-soft-rose text-on-soft-rose'
                              }`}
                            >
                              {att.isPassed ? 'Lulus' : 'Tidak Lulus'}
                            </span>
                            <Link
                              href={`/student/reports/${att.id}`}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3 py-1.5 text-[13px] font-medium text-royal-blue hover:bg-soft-blue transition-colors duration-state-change"
                            >
                              <span>Lihat Rapor &amp; Saran AI</span>
                              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
