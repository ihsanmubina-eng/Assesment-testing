'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckSquare,
  Database,
  Download,
  Lock,
  Printer,
  Radio,
  RotateCcw,
  Search,
} from 'lucide-react';
import { CohortTopicBarChart } from '@/components/charts/CompetencyCharts';
import { cn, formatPercent, formatScore } from '@/lib/utils';

interface AnalyticsProps {
  userRole: string;
  defaultPeriodId: number;
  operationalSummary: {
    lockedCount: number;
    lockedExamId: number | null;
    lockedStudentName: string | null;
    pendingGradingCount: number;
    inProgressCount: number;
    ongoingExamsCount: number;
    totalExamsCount: number;
    totalUsersCount: number;
    activeMonitorExamId: number | null;
  };
  periods: Array<{ id: number; name: string; year: number; isActive: boolean }>;
  departments: Array<{ id: number; code: string; name: string }>;
  classes: Array<{ id: number; departmentId: number; name: string }>;
  topics: Array<{ id: number; code: string; name: string }>;
  exams: Array<{ id: number; periodId: number; title: string; status: string }>;
  attempts: Array<{
    id: number;
    userId: number;
    studentName: string;
    identityNumber: string;
    departmentId: number | null;
    departmentName: string;
    classId: number | null;
    className: string;
    examId: number;
    examTitle: string;
    periodId: number;
    periodYear: number;
    passingGrade: number;
    status: string;
    finalPercentage: number | null;
    isPassed: boolean | null;
    violationCount: number;
    weakTopics: Array<{
      topicId: number;
      code: string;
      name: string;
      percentage: number;
    }>;
    topicScores: Array<{
      topicId: number;
      topicName: string;
      percentage: number;
    }>;
  }>;
}

export function AnalyticsDashboardClient({
  userRole,
  defaultPeriodId,
  operationalSummary,
  periods,
  departments,
  classes,
  topics,
  exams,
  attempts,
}: AnalyticsProps) {
  const [periodId, setPeriodId] = useState<number>(defaultPeriodId);
  const [departmentId, setDepartmentId] = useState<number>(0);
  const [classId, setClassId] = useState<number>(0);
  const [examId, setExamId] = useState<number>(0);
  const [passFilter, setPassFilter] = useState<string>('ALL');
  const [weakTopicId, setWeakTopicId] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredClasses = useMemo(
    () =>
      departmentId
        ? classes.filter((c) => c.departmentId === departmentId)
        : classes,
    [classes, departmentId]
  );

  const filteredExams = useMemo(
    () => (periodId ? exams.filter((e) => e.periodId === periodId) : exams),
    [exams, periodId]
  );

  // Scope global (Periode, Jurusan, Kelas, Paket) dipakai oleh KPI & Chart
  const scopedAttempts = useMemo(() => {
    return attempts.filter((a) => {
      if (periodId && a.periodId !== periodId) return false;
      if (departmentId && a.departmentId !== departmentId) return false;
      if (classId && a.classId !== classId) return false;
      if (examId && a.examId !== examId) return false;
      return true;
    });
  }, [attempts, periodId, departmentId, classId, examId]);

  // Filter khusus tabel peserta (Status, Topik lemah, Pencarian)
  const tableAttempts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedAttempts.filter((a) => {
      if (passFilter === 'PASSED' && !(a.status === 'graded' && a.isPassed)) {
        return false;
      }
      if (passFilter === 'FAILED' && !(a.status === 'graded' && !a.isPassed)) {
        return false;
      }
      if (passFilter === 'WAITING' && a.status !== 'waiting_grading') {
        return false;
      }
      if (passFilter === 'LOCKED' && a.status !== 'locked') {
        return false;
      }
      if (
        weakTopicId &&
        !a.weakTopics.some((wt) => wt.topicId === weakTopicId)
      ) {
        return false;
      }
      if (
        q &&
        !a.studentName.toLowerCase().includes(q) &&
        !a.identityNumber.toLowerCase().includes(q) &&
        !a.className.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedAttempts, passFilter, weakTopicId, searchQuery]);

  const hasCustomGlobalFilter =
    periodId !== defaultPeriodId ||
    departmentId !== 0 ||
    classId !== 0 ||
    examId !== 0;

  const hasTableFilter =
    passFilter !== 'ALL' || weakTopicId !== 0 || searchQuery.trim().length > 0;

  const kpi = useMemo(() => {
    const graded = scopedAttempts.filter((a) => a.status === 'graded');
    const passed = graded.filter((a) => a.isPassed).length;
    const passRate =
      graded.length > 0
        ? Math.round(((passed / graded.length) * 100 + Number.EPSILON) * 10) / 10
        : 0;
    const waitingEssay = scopedAttempts.filter(
      (a) => a.status === 'waiting_grading'
    ).length;
    const totalViolations = scopedAttempts.reduce(
      (acc, a) => acc + a.violationCount,
      0
    );

    return {
      totalParticipants: scopedAttempts.length,
      gradedCount: graded.length,
      passedCount: passed,
      passRate,
      waitingEssay,
      totalViolations,
    };
  }, [scopedAttempts]);

  const topicAverages = useMemo(() => {
    const sums = new Map<number, { name: string; sum: number; count: number }>();
    for (const t of topics) {
      sums.set(t.id, { name: t.name, sum: 0, count: 0 });
    }
    for (const att of scopedAttempts) {
      if (att.status !== 'graded') continue;
      for (const ts of att.topicScores) {
        const item = sums.get(ts.topicId) ?? {
          name: ts.topicName,
          sum: 0,
          count: 0,
        };
        item.sum += ts.percentage;
        item.count += 1;
        sums.set(ts.topicId, item);
      }
    }
    return Array.from(sums.entries())
      .map(([id, agg]) => ({
        id,
        name: agg.name,
        count: agg.count,
        average:
          agg.count > 0
            ? Math.round((agg.sum / agg.count + Number.EPSILON) * 10) / 10
            : 0,
      }))
      .filter((t) => t.count > 0);
  }, [scopedAttempts, topics]);

  const excelExportHref = useMemo(() => {
    const qs = new URLSearchParams();
    if (periodId) qs.set('periodId', String(periodId));
    if (departmentId) qs.set('departmentId', String(departmentId));
    if (classId) qs.set('classId', String(classId));
    if (examId) qs.set('examId', String(examId));
    return `/api/exports/analytics/excel?${qs.toString()}`;
  }, [periodId, departmentId, classId, examId]);

  const monitorHref = operationalSummary.lockedExamId
    ? `/teacher/exams/${operationalSummary.lockedExamId}/monitor`
    : operationalSummary.activeMonitorExamId
    ? `/teacher/exams/${operationalSummary.activeMonitorExamId}/monitor`
    : '/teacher/exams';

  return (
    <div className="flex flex-col gap-6">
      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-4">
        <div className="font-headline text-[20px] font-semibold">
          Rekapitulasi Analitik Kompetensi Matematika — AsesmenMTK
        </div>
        <div className="mt-1 text-[12px] text-slate-600">
          Laporan evaluasi agregat tingkat kelulusan dan penguasaan topik
        </div>
      </div>

      {/* 1. Operational Action Strip: Apa yang perlu ditangani sekarang */}
      <section className="no-print grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Card A: Monitoring Live / Sesi Terkunci */}
        <div
          className={cn(
            'flex flex-col justify-between gap-4 rounded-md border p-5',
            operationalSummary.lockedCount > 0
              ? 'border-rose/30 bg-soft-rose/35'
              : 'border-light-outline bg-light-surface-card'
          )}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-[13px] font-medium text-light-on-surface">
                {operationalSummary.lockedCount > 0 ? (
                  <Lock className="h-4 w-4 text-rose" strokeWidth={1.5} />
                ) : (
                  <Radio className="h-4 w-4 text-royal-blue" strokeWidth={1.5} />
                )}
                <span>Pengawasan Ujian Live</span>
              </span>
              {operationalSummary.lockedCount > 0 ? (
                <span className="rounded bg-soft-rose px-2 py-0.5 font-mono text-[11px] font-medium text-on-soft-rose tabular-nums">
                  {operationalSummary.lockedCount} terkunci
                </span>
              ) : (
                <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                  {operationalSummary.ongoingExamsCount} sesi aktif
                </span>
              )}
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-light-on-surface-variant">
              {operationalSummary.lockedCount > 0
                ? `${operationalSummary.lockedStudentName ?? 'Peserta'} menunggu verifikasi buka kunci agar dapat melanjutkan ujian.`
                : operationalSummary.inProgressCount > 0
                ? `${operationalSummary.inProgressCount} mahasiswa sedang mengerjakan ujian saat ini.`
                : 'Belum ada peserta aktif yang sedang mengerjakan ujian.'}
            </p>
          </div>

          <Link
            href={monitorHref}
            className={cn(
              'inline-flex h-9 w-fit items-center gap-1.5 rounded px-3.5 text-[13px] font-medium transition-colors duration-state-change',
              operationalSummary.lockedCount > 0
                ? 'bg-rose text-white hover:opacity-95'
                : 'border border-light-outline bg-light-surface text-light-on-surface hover:bg-light-surface-variant'
            )}
          >
            <span>
              {operationalSummary.lockedCount > 0
                ? 'Buka Kunci di Monitor'
                : 'Buka Monitoring Live'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </Link>
        </div>

        {/* Card B: Antrean Koreksi Essay */}
        <div
          className={cn(
            'flex flex-col justify-between gap-4 rounded-md border p-5',
            operationalSummary.pendingGradingCount > 0
              ? 'border-amber/35 bg-soft-amber/35'
              : 'border-light-outline bg-light-surface-card'
          )}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-[13px] font-medium text-light-on-surface">
                <CheckSquare
                  className={cn(
                    'h-4 w-4',
                    operationalSummary.pendingGradingCount > 0
                      ? 'text-amber'
                      : 'text-slate-muted'
                  )}
                  strokeWidth={1.5}
                />
                <span>Koreksi Essay</span>
              </span>
              <span
                className={cn(
                  'rounded px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums',
                  operationalSummary.pendingGradingCount > 0
                    ? 'bg-soft-amber text-on-soft-amber'
                    : 'bg-light-surface-variant text-slate-muted'
                )}
              >
                {operationalSummary.pendingGradingCount} antrean
              </span>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-light-on-surface-variant">
              {operationalSummary.pendingGradingCount > 0
                ? `${operationalSummary.pendingGradingCount} peserta menunggu penilaian Essay sebelum rapor dapat dirilis.`
                : 'Seluruh jawaban Essay sudah dinilai dan rapor telah dirilis.'}
            </p>
          </div>

          <Link
            href="/teacher/grading"
            className={cn(
              'inline-flex h-9 w-fit items-center gap-1.5 rounded px-3.5 text-[13px] font-medium transition-colors duration-state-change',
              operationalSummary.pendingGradingCount > 0
                ? 'bg-royal-blue text-white hover:bg-royal-blue-hover'
                : 'border border-light-outline bg-light-surface text-light-on-surface hover:bg-light-surface-variant'
            )}
          >
            <span>
              {operationalSummary.pendingGradingCount > 0
                ? 'Buka Antrean Koreksi'
                : 'Lihat Riwayat Koreksi'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </Link>
        </div>

        {/* Card C: Konteks Role (Admin -> Data Master, Dosen -> Paket Ujian) */}
        {userRole === 'admin' ? (
          <div className="flex flex-col justify-between gap-4 rounded-md border border-light-outline bg-light-surface-card p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[13px] font-medium text-light-on-surface">
                  <Database className="h-4 w-4 text-slate-muted" strokeWidth={1.5} />
                  <span>Data Master Sistem</span>
                </span>
                <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                  {operationalSummary.totalUsersCount} akun
                </span>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-light-on-surface-variant tabular-nums">
                {departments.length} jurusan · {classes.length} kelas · {topics.length} topik aktif · {operationalSummary.totalExamsCount} paket ujian.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/admin/master-data"
                className="inline-flex h-9 items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3.5 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
              >
                <span>Kelola Data Master</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </Link>
              <Link
                href="/teacher/exams"
                className="inline-flex h-9 items-center rounded px-2.5 text-[13px] font-medium text-royal-blue hover:bg-soft-blue transition-colors duration-state-change"
              >
                Paket Ujian
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-col justify-between gap-4 rounded-md border border-light-outline bg-light-surface-card p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[13px] font-medium text-light-on-surface">
                  <BookOpen className="h-4 w-4 text-slate-muted" strokeWidth={1.5} />
                  <span>Paket Ujian &amp; Bank Soal</span>
                </span>
                <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                  {operationalSummary.totalExamsCount} paket
                </span>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-light-on-surface-variant">
                Buat paket baru, impor soal Excel + ZIP, atau atur publikasi sesi kelas.
              </p>
            </div>

            <Link
              href="/teacher/exams"
              className="inline-flex h-9 w-fit items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3.5 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
            >
              <span>Kelola Paket Ujian</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </div>
        )}
      </section>

      {/* 2. Global Scope Filter Bar + Export Actions (ringkas, 4 filter utama) */}
      <section className="no-print rounded-md border border-light-outline bg-light-surface-card p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[12px] font-medium text-slate-muted">
                Periode
              </label>
              <select
                value={periodId}
                onChange={(e) => {
                  setPeriodId(Number(e.target.value));
                  setExamId(0);
                }}
                className="mt-1 h-9 w-full rounded border border-light-outline bg-white px-3 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
              >
                <option value={0}>Semua Periode</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.year} {p.isActive ? '(Aktif)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-muted">
                Jurusan
              </label>
              <select
                value={departmentId}
                onChange={(e) => {
                  setDepartmentId(Number(e.target.value));
                  setClassId(0);
                }}
                className="mt-1 h-9 w-full rounded border border-light-outline bg-white px-3 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
              >
                <option value={0}>Semua Jurusan</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-muted">
                Kelas
              </label>
              <select
                value={classId}
                onChange={(e) => setClassId(Number(e.target.value))}
                className="mt-1 h-9 w-full rounded border border-light-outline bg-white px-3 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
              >
                <option value={0}>Semua Kelas</option>
                {filteredClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-muted">
                Paket Ujian
              </label>
              <select
                value={examId}
                onChange={(e) => setExamId(Number(e.target.value))}
                className="mt-1 h-9 w-full rounded border border-light-outline bg-white px-3 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
              >
                <option value={0}>Semua Paket</option>
                {filteredExams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasCustomGlobalFilter && (
              <button
                type="button"
                onClick={() => {
                  setPeriodId(defaultPeriodId);
                  setDepartmentId(0);
                  setClassId(0);
                  setExamId(0);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3 text-[12px] font-medium text-light-on-surface-variant hover:bg-light-surface-variant"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Reset</span>
              </button>
            )}
            <a
              href={excelExportHref}
              className="inline-flex h-9 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded border border-light-outline bg-light-surface-card px-3 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
            >
              <Download className="h-4 w-4 shrink-0 text-emerald" strokeWidth={1.5} />
              <span>Export Excel</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded bg-royal-blue px-3.5 text-[13px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
            >
              <Printer className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>Cetak PDF</span>
            </button>
          </div>
        </div>
      </section>

      {/* 3. 4 KPI Cards (unslop: numbers only, clickable for quick table focus) */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setPassFilter('ALL')}
          className={cn(
            'rounded-md border bg-light-surface-card p-3.5 sm:p-5 text-left transition-colors duration-state-change',
            passFilter === 'ALL'
              ? 'border-light-outline-strong'
              : 'border-light-outline hover:border-light-outline-strong'
          )}
        >
          <div className="text-[12px] sm:text-[13px] text-slate-muted">Total Peserta</div>
          <div className="mt-2 font-headline text-[22px] sm:text-[28px] font-semibold leading-none text-light-on-surface tabular-nums">
            {kpi.totalParticipants}
          </div>
          <div className="mt-2 text-[11px] sm:text-[12px] text-slate-muted tabular-nums">
            {kpi.gradedCount} selesai dinilai final
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setPassFilter((prev) => (prev === 'PASSED' ? 'ALL' : 'PASSED'))
          }
          className={cn(
            'rounded-md border bg-light-surface-card p-3.5 sm:p-5 text-left transition-colors duration-state-change',
            passFilter === 'PASSED'
              ? 'border-royal-blue bg-soft-blue/25'
              : 'border-light-outline hover:border-light-outline-strong'
          )}
        >
          <div className="text-[12px] sm:text-[13px] text-slate-muted">Tingkat Kelulusan</div>
          <div className="mt-2 font-headline text-[22px] sm:text-[28px] font-semibold leading-none text-royal-blue tabular-nums">
            {formatPercent(kpi.passRate)}
          </div>
          <div className="mt-2 text-[11px] sm:text-[12px] text-slate-muted tabular-nums">
            {kpi.passedCount} dari {kpi.gradedCount} lulus KKM
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setPassFilter((prev) => (prev === 'WAITING' ? 'ALL' : 'WAITING'))
          }
          className={cn(
            'rounded-md border bg-light-surface-card p-3.5 sm:p-5 text-left transition-colors duration-state-change',
            passFilter === 'WAITING'
              ? 'border-amber bg-soft-amber/30'
              : 'border-light-outline hover:border-light-outline-strong'
          )}
        >
          <div className="text-[12px] sm:text-[13px] text-slate-muted">Menunggu Koreksi</div>
          <div
            className={cn(
              'mt-2 font-headline text-[22px] sm:text-[28px] font-semibold leading-none tabular-nums',
              kpi.waitingEssay > 0 ? 'text-amber' : 'text-light-on-surface'
            )}
          >
            {kpi.waitingEssay}
          </div>
          <div className="mt-2 text-[11px] sm:text-[12px] text-slate-muted">
            {kpi.waitingEssay > 0
              ? 'Klik untuk saring di tabel'
              : 'Seluruh antrean selesai'}
          </div>
        </button>

        <div className="rounded-md border border-light-outline bg-light-surface-card p-3.5 sm:p-5">
          <div className="text-[12px] sm:text-[13px] text-slate-muted">Insiden Pelanggaran</div>
          <div
            className={cn(
              'mt-2 font-headline text-[22px] sm:text-[28px] font-semibold leading-none tabular-nums',
              kpi.totalViolations > 0 ? 'text-rose' : 'text-emerald'
            )}
          >
            {kpi.totalViolations}
          </div>
          <div className="mt-2 text-[11px] sm:text-[12px] text-slate-muted">
            Akumulasi strike pada filter ini
          </div>
        </div>
      </section>

      {/* 4. Main Chart (2/3 width) + Weak Topic Priority List (1/3 width) */}
      <section className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-12">
        <div className="print-break-avoid lg:col-span-8 rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline pb-4">
            <div>
              <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
                Rata-rata Penguasaan per Topik
              </h2>
              <p className="text-[12px] text-slate-muted">
                Topik di bawah 60% ditandai merah sebagai prioritas penguatan materi
              </p>
            </div>
            <div className="flex items-center gap-3 text-[12px] text-slate-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-royal-blue" />
                &ge; 60% Memadai
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose" />
                &lt; 60% Kritis
              </span>
            </div>
          </div>

          <div className="mt-4">
            {topicAverages.length > 0 ? (
              <CohortTopicBarChart topics={topicAverages} />
            ) : (
              <div className="py-12 text-center text-[14px] text-slate-muted">
                Belum ada peserta dengan nilai final pada filter yang dipilih.
              </div>
            )}
          </div>
        </div>

        <div className="print-break-avoid lg:col-span-4 rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Prioritas Evaluasi Materi
            </h2>
            <p className="mt-0.5 text-[12px] text-slate-muted">
              Klik topik untuk menyaring peserta yang perlu penguatan
            </p>

            <div className="mt-4 flex flex-col gap-2.5">
              {[...topicAverages]
                .sort((a, b) => a.average - b.average)
                .map((item) => {
                  const isWeak = item.average < 60;
                  const active = weakTopicId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setWeakTopicId((prev) => (prev === item.id ? 0 : item.id))
                      }
                      className={cn(
                        'flex w-full items-center justify-between rounded border px-3.5 py-2.5 text-left transition-colors duration-state-change',
                        active
                          ? 'border-royal-blue bg-soft-blue/50'
                          : 'border-light-outline bg-light-surface hover:bg-light-surface-variant'
                      )}
                    >
                      <div>
                        <div className="text-[13px] font-medium text-light-on-surface">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-muted tabular-nums">
                          {item.count} peserta dinilai
                        </div>
                      </div>
                      <span
                        className={cn(
                          'rounded px-2 py-0.5 font-mono text-[12px] font-semibold tabular-nums',
                          isWeak
                            ? 'bg-soft-rose text-on-soft-rose'
                            : 'bg-soft-blue text-on-soft-blue'
                        )}
                      >
                        {formatPercent(item.average)}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="rounded border border-light-outline bg-light-surface p-3 text-[12px] leading-relaxed text-slate-muted">
            Pilih tombol aksi di setiap baris tabel untuk membuka rapor individu,
            melanjutkan koreksi Essay, atau memantau sesi langsung.
          </div>
        </div>
      </section>

      {/* 5. Tabel Performa Peserta + Kontrol Pencarian & Filter Lokal */}
      <section className="overflow-hidden rounded-md border border-light-outline bg-light-surface-card">
        <div className="flex flex-col gap-3 border-b border-light-outline px-4 py-4 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Daftar Performa Peserta
            </h2>
            <span className="font-mono text-[12px] text-slate-muted tabular-nums">
              {tableAttempts.length} dari {scopedAttempts.length}
            </span>
          </div>

          <div className="no-print grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-muted"
                strokeWidth={1.5}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau NIM"
                className="h-9 w-full rounded border border-light-outline bg-white pl-8 pr-3 text-[13px] text-light-on-surface placeholder:text-slate-muted focus:border-royal-blue focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <select
                aria-label="Filter status peserta"
                value={passFilter}
                onChange={(e) => setPassFilter(e.target.value)}
                className="h-9 w-full sm:w-auto rounded border border-light-outline bg-white px-2.5 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
              >
                <option value="ALL">Semua Status</option>
                <option value="PASSED">Lulus KKM</option>
                <option value="FAILED">Tidak Lulus</option>
                <option value="WAITING">Menunggu Koreksi</option>
                <option value="LOCKED">Sesi Terkunci</option>
              </select>

              <select
                aria-label="Filter topik lemah"
                value={weakTopicId}
                onChange={(e) => setWeakTopicId(Number(e.target.value))}
                className="h-9 w-full sm:w-auto rounded border border-light-outline bg-white px-2.5 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
              >
                <option value={0}>Semua Topik</option>
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    Lemah: {t.name}
                  </option>
                ))}
              </select>
            </div>

            {hasTableFilter && (
              <button
                type="button"
                onClick={() => {
                  setPassFilter('ALL');
                  setWeakTopicId(0);
                  setSearchQuery('');
                }}
                className="inline-flex h-9 w-full sm:w-auto items-center justify-center rounded border border-light-outline bg-light-surface px-2.5 text-[12px] font-medium text-light-on-surface-variant hover:bg-light-surface-variant"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Mobile Card View (< md) */}
        <div className="divide-y divide-light-outline md:hidden">
          {tableAttempts.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-slate-muted">
              Tidak ada data peserta yang cocok dengan filter saat ini.
            </div>
          ) : (
            tableAttempts.map((row) => (
              <div key={row.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-light-on-surface">
                      {row.studentName}
                    </div>
                    <div className="font-mono text-[11px] text-slate-muted tabular-nums">
                      {row.identityNumber} · {row.className}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono text-[15px] font-semibold text-light-on-surface tabular-nums">
                      {row.status === 'graded'
                        ? `${formatScore(row.finalPercentage)}%`
                        : '—'}
                    </div>
                    <div className="mt-0.5">
                      {row.status === 'graded' ? (
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 text-[11px] font-medium',
                            row.isPassed
                              ? 'bg-soft-emerald text-on-soft-emerald'
                              : 'bg-soft-rose text-on-soft-rose'
                          )}
                        >
                          {row.isPassed ? 'Lulus' : 'Tidak Lulus'}
                        </span>
                      ) : row.status === 'waiting_grading' ? (
                        <span className="rounded bg-soft-amber px-2 py-0.5 text-[11px] font-medium text-on-soft-amber">
                          Menunggu Koreksi
                        </span>
                      ) : row.status === 'locked' ? (
                        <span className="rounded bg-soft-rose px-2 py-0.5 text-[11px] font-medium text-on-soft-rose">
                          Terkunci
                        </span>
                      ) : (
                        <span className="rounded bg-soft-blue px-2 py-0.5 text-[11px] font-medium text-on-soft-blue">
                          Mengerjakan
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-muted">
                  <span className="truncate">
                    {row.examTitle} ({row.periodYear})
                  </span>
                  <span
                    className={cn(
                      'font-mono tabular-nums',
                      row.violationCount > 0 ? 'font-semibold text-rose' : ''
                    )}
                  >
                    Strike: {row.violationCount}
                  </span>
                </div>

                {row.weakTopics.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {row.weakTopics.slice(0, 2).map((wt) => (
                      <span
                        key={wt.topicId}
                        className="rounded bg-soft-rose px-2 py-0.5 text-[11px] font-medium text-on-soft-rose"
                      >
                        {wt.name}
                      </span>
                    ))}
                  </div>
                )}

                <div className="no-print pt-1">
                  {row.status === 'graded' ? (
                    <Link
                      href={`/teacher/students/${row.userId}/reports/${row.id}`}
                      className="inline-flex h-9 w-full items-center justify-center gap-1 rounded border border-light-outline bg-light-surface px-3 text-[12px] font-medium text-royal-blue hover:bg-soft-blue"
                    >
                      <span>Lihat Rapor</span>
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </Link>
                  ) : row.status === 'waiting_grading' ? (
                    <Link
                      href={`/teacher/grading/${row.id}`}
                      className="inline-flex h-9 w-full items-center justify-center gap-1 rounded bg-royal-blue px-3 text-[12px] font-medium text-white hover:bg-royal-blue-hover"
                    >
                      <span>Koreksi Essay</span>
                    </Link>
                  ) : (
                    <Link
                      href={`/teacher/exams/${row.examId}/monitor`}
                      className="inline-flex h-9 w-full items-center justify-center gap-1 rounded border border-light-outline bg-light-surface px-3 text-[12px] font-medium text-light-on-surface hover:bg-light-surface-variant"
                    >
                      <span>Monitor Sesi</span>
                    </Link>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop & Tablet Table View (md+) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-light-outline bg-light-surface text-[12px] font-medium text-slate-muted">
                <th className="px-6 py-3">Mahasiswa</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3">Paket Ujian</th>
                <th className="px-4 py-3 text-right">Nilai Akhir</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Topik Perlu Penguatan</th>
                <th className="px-4 py-3 text-right">Strike</th>
                <th className="no-print px-6 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline">
              {tableAttempts.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-6 py-8 text-center text-[14px] text-slate-muted"
                  >
                    Tidak ada data peserta yang cocok dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                tableAttempts.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-light-surface/80 transition-colors duration-state-change"
                  >
                    <td className="px-6 py-3.5">
                      <div className="font-medium text-light-on-surface">
                        {row.studentName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-muted tabular-nums">
                        {row.identityNumber}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[12px] text-light-on-surface-variant">
                      {row.className}
                    </td>
                    <td className="px-4 py-3.5 text-light-on-surface-variant">
                      <div>{row.examTitle}</div>
                      <div className="font-mono text-[11px] text-slate-muted tabular-nums">
                        Periode {row.periodYear}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-light-on-surface tabular-nums">
                      {row.status === 'graded'
                        ? `${formatScore(row.finalPercentage)}%`
                        : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      {row.status === 'graded' ? (
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 text-[11px] font-medium',
                            row.isPassed
                              ? 'bg-soft-emerald text-on-soft-emerald'
                              : 'bg-soft-rose text-on-soft-rose'
                          )}
                        >
                          {row.isPassed ? 'Lulus' : 'Tidak Lulus'}
                        </span>
                      ) : row.status === 'waiting_grading' ? (
                        <span className="rounded bg-soft-amber px-2 py-0.5 text-[11px] font-medium text-on-soft-amber">
                          Menunggu Koreksi
                        </span>
                      ) : row.status === 'locked' ? (
                        <span className="rounded bg-soft-rose px-2 py-0.5 text-[11px] font-medium text-on-soft-rose">
                          Terkunci
                        </span>
                      ) : (
                        <span className="rounded bg-soft-blue px-2 py-0.5 text-[11px] font-medium text-on-soft-blue">
                          Mengerjakan
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {row.weakTopics.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {row.weakTopics.slice(0, 2).map((wt) => (
                            <span
                              key={wt.topicId}
                              className="rounded bg-soft-rose px-2 py-0.5 text-[11px] font-medium text-on-soft-rose"
                            >
                              {wt.name}
                            </span>
                          ))}
                        </div>
                      ) : row.status === 'graded' ? (
                        <span className="text-[12px] text-slate-muted">
                          Semua topik &ge; 60%
                        </span>
                      ) : (
                        <span className="text-[12px] text-slate-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      <span
                        className={cn(
                          row.violationCount > 0
                            ? 'font-semibold text-rose'
                            : 'text-slate-muted'
                        )}
                      >
                        {row.violationCount}
                      </span>
                    </td>
                    <td className="no-print px-6 py-3.5 text-right">
                      {row.status === 'graded' ? (
                        <Link
                          href={`/teacher/students/${row.userId}/reports/${row.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded border border-light-outline bg-light-surface px-2.5 text-[12px] font-medium text-royal-blue hover:bg-soft-blue"
                        >
                          <span>Lihat Rapor</span>
                          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </Link>
                      ) : row.status === 'waiting_grading' ? (
                        <Link
                          href={`/teacher/grading/${row.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded bg-royal-blue px-2.5 text-[12px] font-medium text-white hover:bg-royal-blue-hover"
                        >
                          <span>Koreksi Essay</span>
                        </Link>
                      ) : (
                        <Link
                          href={`/teacher/exams/${row.examId}/monitor`}
                          className="inline-flex h-8 items-center gap-1 rounded border border-light-outline bg-light-surface px-2.5 text-[12px] font-medium text-light-on-surface hover:bg-light-surface-variant"
                        >
                          <span>Monitor</span>
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
