import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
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
import { cn, formatDateTimeId, formatScore } from '@/lib/utils';
import { StudentHeader } from '@/components/layout/StudentHeader';
import { LiveCountdownText } from '@/components/student/LiveCountdownText';

export const dynamic = 'force-dynamic';

export default async function StudentDashboardPage(context: {
  searchParams: Promise<{ submitted?: string }>;
}) {
  const sessionUser = await requireRole(['student']);
  const { submitted } = await context.searchParams;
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

  const priorityOrder = (status?: string) => {
    if (status === 'locked') return 0;
    if (status === 'in_progress') return 1;
    return 2;
  };

  const uncompletedActiveExams = activeExams
    .filter((exam) => {
      const att = exam.attempts[0];
      return !att || att.status === 'in_progress' || att.status === 'locked';
    })
    .sort(
      (a, b) =>
        priorityOrder(a.attempts[0]?.status) - priorityOrder(b.attempts[0]?.status)
    );

  const waitingGradingCount = historyAttempts.filter(
    (a) => a.status === 'waiting_grading'
  ).length;
  const latestGraded = historyAttempts.find((a) => a.status === 'graded') ?? null;

  return (
    <div className="min-h-screen bg-light-surface">
      <StudentHeader
        user={sessionUser}
        classNameLabel={dbUser?.academicClass?.name}
      />

      <main className="mx-auto flex max-w-5xl flex-col gap-6 sm:gap-8 px-3 py-5 sm:px-6 sm:py-8">
        {/* Post-submit confirmation banner (Essay waiting grading) */}
        {submitted === 'waiting_grading' && (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-emerald/30 bg-soft-emerald/60 p-4 text-[13px] text-on-soft-emerald">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald"
                strokeWidth={1.75}
              />
              <div>
                <div className="font-medium">
                  Jawaban ujian Anda berhasil dikumpulkan
                </div>
                <p className="mt-0.5 text-[13px] leading-relaxed text-on-soft-emerald/90">
                  Soal Pilihan Ganda sudah direkap otomatis. Nilai akhir dan rapor
                  kompetensi akan terbuka otomatis setelah dosen menyelesaikan
                  koreksi soal Essay.
                </p>
              </div>
            </div>
            <Link
              href="/student/dashboard"
              className="rounded border border-emerald/30 bg-white/80 px-2.5 py-1 text-[12px] font-medium text-on-soft-emerald hover:bg-white"
            >
              Tutup
            </Link>
          </div>
        )}

        {/* Identity Header */}
        <section className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between border-b border-light-outline pb-5">
          <div className="min-w-0">
            <h1 className="font-headline text-[21px] sm:text-[24px] font-semibold text-light-on-surface">
              Beranda Asesmen
            </h1>
            <p className="mt-1 text-[13px] sm:text-[14px] text-slate-muted">
              {dbUser?.name} · NIM{' '}
              <span className="font-mono tabular-nums">{dbUser?.identityNumber}</span>
              {dbUser?.academicClass ? ` · Kelas ${dbUser.academicClass.name}` : ''}
              {dbUser?.department ? ` (${dbUser.department.name})` : ''}
            </p>
          </div>
          {latestGraded && (
            <Link
              href={`/student/reports/${latestGraded.id}`}
              className="inline-flex h-10 w-full sm:w-auto items-center justify-center gap-2 rounded border border-light-outline bg-light-surface-card px-4 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
            >
              <FileBarChart2 className="h-4 w-4 shrink-0 text-royal-blue" strokeWidth={1.5} />
              <span>Rapor Terakhir ({latestGraded.exam.period.year})</span>
            </Link>
          )}
        </section>

        {/* Compact 3-Stat Student Overview */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
            <div className="text-[13px] text-slate-muted">Ujian Perlu Dikerjakan</div>
            <div className="mt-2 font-headline text-[26px] font-semibold leading-none text-light-on-surface tabular-nums">
              {uncompletedActiveExams.length}
            </div>
            <div className="mt-2 text-[12px] text-slate-muted">
              {uncompletedActiveExams.some((e) => e.attempts[0]?.status === 'locked')
                ? 'Ada sesi terkunci yang butuh pengawas'
                : uncompletedActiveExams.some(
                    (e) => e.attempts[0]?.status === 'in_progress'
                  )
                ? 'Ada sesi yang sedang berjalan'
                : 'Sesi aktif untuk kelas Anda'}
            </div>
          </div>

          <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
            <div className="text-[13px] text-slate-muted">Menunggu Koreksi Dosen</div>
            <div
              className={cn(
                'mt-2 font-headline text-[26px] font-semibold leading-none tabular-nums',
                waitingGradingCount > 0 ? 'text-amber' : 'text-light-on-surface'
              )}
            >
              {waitingGradingCount}
            </div>
            <div className="mt-2 text-[12px] text-slate-muted">
              {waitingGradingCount > 0
                ? 'Rapor dirilis otomatis setelah dinilai'
                : 'Tidak ada jawaban menunggu nilai'}
            </div>
          </div>

          <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
            <div className="text-[13px] text-slate-muted">Nilai Rapor Terakhir</div>
            <div className="mt-2 font-headline text-[26px] font-semibold leading-none text-royal-blue tabular-nums">
              {latestGraded ? `${formatScore(latestGraded.finalPercentage)}%` : '—'}
            </div>
            <div className="mt-2 truncate text-[12px] text-slate-muted">
              {latestGraded
                ? `${latestGraded.isPassed ? 'Lulus' : 'Belum lulus'} KKM ${latestGraded.exam.passingGrade}% · ${latestGraded.exam.title}`
                : 'Belum ada rapor yang terbit'}
            </div>
          </div>
        </section>

        {/* Active Exams Section */}
        <section className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
                Sesi Ujian Aktif
              </h2>
              <p className="text-[12px] text-slate-muted">
                Urutan prioritas dari sesi terkunci, sedang berlangsung, hingga siap dimulai
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap font-mono text-[12px] text-slate-muted tabular-nums">
              {uncompletedActiveExams.length} sesi
            </span>
          </div>

          {uncompletedActiveExams.length === 0 ? (
            <div className="rounded-md border border-light-outline bg-light-surface-card p-6 text-[14px] text-slate-muted">
              Tidak ada sesi ujian aktif yang perlu dikerjakan saat ini.
            </div>
          ) : (
            <div
              className={cn(
                'grid grid-cols-1 gap-4',
                uncompletedActiveExams.length > 1 && 'md:grid-cols-2'
              )}
            >
              {uncompletedActiveExams.map((exam) => {
                const attempt = exam.attempts[0];
                const pgCount = exam.questions.filter((q) => q.type === 'pg').length;
                const essayCount = exam.questions.filter(
                  (q) => q.type === 'essay'
                ).length;
                const remaining = attempt
                  ? computeRemainingSeconds(attempt.endsAt)
                  : exam.durationMinutes * 60;

                const isInProgress = attempt?.status === 'in_progress';
                const isLocked = attempt?.status === 'locked';

                return (
                  <div
                    key={exam.id}
                    className={cn(
                      'flex flex-col justify-between rounded-md border bg-light-surface-card p-5 sm:p-6',
                      isLocked
                        ? 'border-rose/35 bg-soft-rose/20'
                        : isInProgress
                        ? 'border-royal-blue/40'
                        : 'border-light-outline'
                    )}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {isLocked ? (
                          <span className="rounded bg-soft-rose px-2.5 py-1 text-[12px] font-medium text-on-soft-rose tabular-nums">
                            Sesi Terkunci ({attempt.violationCount}/
                            {attempt.maxViolationsOverride ?? exam.maxViolations}{' '}
                            Strike)
                          </span>
                        ) : isInProgress ? (
                          <span className="inline-flex items-center gap-1.5 rounded bg-soft-amber px-2.5 py-1 text-[12px] font-medium text-on-soft-amber">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber" />
                            Sedang Berlangsung
                          </span>
                        ) : (
                          <span className="rounded bg-soft-blue px-2.5 py-1 text-[12px] font-medium text-on-soft-blue">
                            Siap Dimulai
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

                      {isLocked && (
                        <p className="mt-2.5 rounded border border-rose/25 bg-white/80 px-3 py-2 text-[12px] text-on-soft-rose">
                          Jawaban terakhir Anda tersimpan aman. Hubungi dosen pengawas
                          untuk membuka kunci sesi agar dapat melanjutkan pengerjaan.
                        </p>
                      )}

                      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-light-outline pt-4 sm:grid-cols-3">
                        <div className="rounded bg-light-surface p-2.5 sm:p-3">
                          <div className="text-[11px] text-slate-muted">
                            Jumlah Soal
                          </div>
                          <div className="mt-0.5 font-headline text-[14px] font-semibold text-light-on-surface tabular-nums">
                            {exam.questions.length} Soal
                          </div>
                          <div className="text-[11px] text-slate-muted tabular-nums">
                            {pgCount} PG
                            {essayCount > 0 ? `, ${essayCount} Essay` : ' (Full PG)'}
                          </div>
                        </div>
                        <div className="rounded bg-light-surface p-2.5 sm:p-3">
                          <div className="text-[11px] text-slate-muted">
                            {attempt ? 'Sisa Waktu' : 'Durasi'}
                          </div>
                          <div className="mt-0.5 font-headline text-[14px] font-semibold text-light-on-surface tabular-nums">
                            {attempt ? (
                              <LiveCountdownText initialSeconds={remaining} />
                            ) : (
                              `${exam.durationMinutes} Menit`
                            )}
                          </div>
                          <div className="text-[11px] text-slate-muted">
                            Timer sinkron server
                          </div>
                        </div>
                        <div className="col-span-2 flex items-center justify-between rounded bg-light-surface p-2.5 sm:col-span-1 sm:block sm:p-3">
                          <div>
                            <div className="text-[11px] text-slate-muted">
                              Syarat Lulus
                            </div>
                            <div className="mt-0.5 font-headline text-[14px] font-semibold text-light-on-surface tabular-nums">
                              KKM {exam.passingGrade}
                            </div>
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
                          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded border border-rose/30 bg-soft-rose px-4 text-[14px] font-medium text-on-soft-rose hover:bg-rose/15 transition-colors duration-state-change"
                        >
                          <Lock className="h-4 w-4" strokeWidth={1.5} />
                          <span>Lihat Status Kunci Sesi</span>
                        </Link>
                      ) : isInProgress ? (
                        <Link
                          href={`/student/attempts/${attempt.id}`}
                          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded bg-royal-blue px-4 text-[14px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
                        >
                          <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
                          <span>
                            Lanjutkan Ujian (<LiveCountdownText initialSeconds={remaining} />)
                          </span>
                        </Link>
                      ) : (
                        <Link
                          href={`/student/exams/${exam.id}/waiting`}
                          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded bg-royal-blue px-4 text-[14px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
                        >
                          <Play className="h-4 w-4" strokeWidth={1.5} />
                          <span>Baca Ketentuan &amp; Mulai Ujian</span>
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
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Riwayat Ujian &amp; Rapor Kompetensi
            </h2>
            <span className="shrink-0 whitespace-nowrap font-mono text-[12px] text-slate-muted tabular-nums">
              {historyAttempts.length} riwayat
            </span>
          </div>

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

                      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                        {isWaiting ? (
                          <div className="text-left sm:text-right">
                            <span className="inline-flex items-center gap-1.5 rounded bg-soft-amber px-2.5 py-1 text-[12px] font-medium text-on-soft-amber">
                              <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
                              Menunggu Koreksi Dosen
                            </span>
                            <div className="mt-1 text-[11px] text-slate-muted">
                              Rapor terbuka otomatis setelah dinilai
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-3 sm:justify-end">
                              <div className="text-left sm:text-right">
                                <div className="font-headline text-[18px] font-semibold text-light-on-surface tabular-nums">
                                  {formatScore(att.finalPercentage)}%
                                </div>
                                <div className="font-mono text-[11px] text-slate-muted tabular-nums">
                                  KKM {att.exam.passingGrade}%
                                </div>
                              </div>
                              <span
                                className={cn(
                                  'rounded px-2.5 py-1 text-[12px] font-medium',
                                  att.isPassed
                                    ? 'bg-soft-emerald text-on-soft-emerald'
                                    : 'bg-soft-rose text-on-soft-rose'
                                )}
                              >
                                {att.isPassed ? 'Lulus' : 'Tidak Lulus'}
                              </span>
                            </div>
                            <Link
                              href={`/student/reports/${att.id}`}
                              className="inline-flex h-10 sm:h-9 w-full sm:w-auto items-center justify-center gap-1.5 rounded border border-light-outline bg-light-surface px-3 text-[13px] font-medium text-royal-blue hover:bg-soft-blue transition-colors duration-state-change"
                            >
                              <span>Lihat Rapor &amp; Saran</span>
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
