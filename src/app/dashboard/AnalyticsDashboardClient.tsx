'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckSquare,
  Download,
  Printer,
  Radio,
} from 'lucide-react';
import { CohortTopicBarChart } from '@/components/charts/CompetencyCharts';
import { cn, formatPercent, formatScore } from '@/lib/utils';

interface AnalyticsProps {
  defaultPeriodId: number;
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
  defaultPeriodId,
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

  const filteredAttempts = useMemo(() => {
    return attempts.filter((a) => {
      if (periodId && a.periodId !== periodId) return false;
      if (departmentId && a.departmentId !== departmentId) return false;
      if (classId && a.classId !== classId) return false;
      if (examId && a.examId !== examId) return false;

      if (passFilter === 'PASSED' && !(a.status === 'graded' && a.isPassed)) {
        return false;
      }
      if (passFilter === 'FAILED' && !(a.status === 'graded' && !a.isPassed)) {
        return false;
      }
      if (passFilter === 'WAITING' && a.status !== 'waiting_grading') {
        return false;
      }

      if (
        weakTopicId &&
        !a.weakTopics.some((wt) => wt.topicId === weakTopicId)
      ) {
        return false;
      }

      return true;
    });
  }, [attempts, periodId, departmentId, classId, examId, passFilter, weakTopicId]);

  const kpi = useMemo(() => {
    const graded = filteredAttempts.filter((a) => a.status === 'graded');
    const passed = graded.filter((a) => a.isPassed).length;
    const passRate =
      graded.length > 0
        ? Math.round(((passed / graded.length) * 100 + Number.EPSILON) * 10) / 10
        : 0;
    const waitingEssay = filteredAttempts.filter(
      (a) => a.status === 'waiting_grading'
    ).length;
    const totalViolations = filteredAttempts.reduce(
      (acc, a) => acc + a.violationCount,
      0
    );

    return {
      totalParticipants: filteredAttempts.length,
      gradedCount: graded.length,
      passedCount: passed,
      passRate,
      waitingEssay,
      totalViolations,
    };
  }, [filteredAttempts]);

  const topicAverages = useMemo(() => {
    const sums = new Map<number, { name: string; sum: number; count: number }>();
    for (const t of topics) {
      sums.set(t.id, { name: t.name, sum: 0, count: 0 });
    }
    for (const att of filteredAttempts) {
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
  }, [filteredAttempts, topics]);

  const excelExportHref = useMemo(() => {
    const qs = new URLSearchParams();
    if (periodId) qs.set('periodId', String(periodId));
    if (departmentId) qs.set('departmentId', String(departmentId));
    if (classId) qs.set('classId', String(classId));
    if (examId) qs.set('examId', String(examId));
    return `/api/exports/analytics/excel?${qs.toString()}`;
  }, [periodId, departmentId, classId, examId]);

  const ongoingMonitorExam =
    filteredExams.find((e) => e.status === 'ongoing') ?? filteredExams[0];

  return (
    <div className="flex flex-col gap-6">
      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-4">
        <div className="font-headline text-[20px] font-semibold">
          REKAPITULASI ANALITIK KOMPETENSI MATEMATIKA — ASESMENMTK
        </div>
        <div className="mt-1 text-[12px] text-slate-600">
          Laporan evaluasi agregat tingkat kelulusan dan penguasaan topik
        </div>
      </div>

      {/* Global Filter Bar & Export Buttons */}
      <section className="no-print rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="block text-[12px] font-medium text-slate-muted">
              Periode Tahun
            </label>
            <select
              value={periodId}
              onChange={(e) => {
                setPeriodId(Number(e.target.value));
                setExamId(0);
              }}
              className="mt-1 h-10 w-full rounded border border-light-outline bg-white px-3 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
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
              className="mt-1 h-10 w-full rounded border border-light-outline bg-white px-3 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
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
              Kelas / Angkatan
            </label>
            <select
              value={classId}
              onChange={(e) => setClassId(Number(e.target.value))}
              className="mt-1 h-10 w-full rounded border border-light-outline bg-white px-3 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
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
              className="mt-1 h-10 w-full rounded border border-light-outline bg-white px-3 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
            >
              <option value={0}>Semua Paket</option>
              {filteredExams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-slate-muted">
              Status Kelulusan
            </label>
            <select
              value={passFilter}
              onChange={(e) => setPassFilter(e.target.value)}
              className="mt-1 h-10 w-full rounded border border-light-outline bg-white px-3 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
            >
              <option value="ALL">Semua Status</option>
              <option value="PASSED">Lulus KKM</option>
              <option value="FAILED">Tidak Lulus</option>
              <option value="WAITING">Menunggu Koreksi Essay</option>
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-slate-muted">
              Topik Terlemah (&lt;60%)
            </label>
            <select
              value={weakTopicId}
              onChange={(e) => setWeakTopicId(Number(e.target.value))}
              className="mt-1 h-10 w-full rounded border border-light-outline bg-white px-3 text-[13px] text-light-on-surface focus:border-royal-blue focus:outline-none"
            >
              <option value={0}>Semua Topik</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  Kurang di {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-light-outline pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {ongoingMonitorExam && (
              <Link
                href={`/teacher/exams/${ongoingMonitorExam.id}/monitor`}
                className="inline-flex min-h-[38px] items-center gap-2 rounded border border-light-outline bg-light-surface px-3.5 py-1.5 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
              >
                <Radio className="h-4 w-4 text-royal-blue" strokeWidth={1.5} />
                <span>Buka Monitoring Live</span>
              </Link>
            )}
            {kpi.waitingEssay > 0 && (
              <Link
                href="/teacher/grading"
                className="inline-flex min-h-[38px] items-center gap-2 rounded border border-amber/30 bg-soft-amber px-3.5 py-1.5 text-[13px] font-medium text-on-soft-amber hover:bg-amber/15 transition-colors duration-state-change"
              >
                <CheckSquare className="h-4 w-4" strokeWidth={1.5} />
                <span>Koreksi {kpi.waitingEssay} Essay</span>
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={excelExportHref}
              className="inline-flex min-h-[38px] items-center gap-2 rounded border border-light-outline bg-light-surface-card px-3.5 py-1.5 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
            >
              <Download className="h-4 w-4 text-emerald" strokeWidth={1.5} />
              <span>Export Excel (3 Sheet)</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[38px] items-center gap-2 rounded bg-royal-blue px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
            >
              <Printer className="h-4 w-4" strokeWidth={1.5} />
              <span>Export PDF Rekap</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4 KPI Cards (unslop: numbers only, label + figure + clear comparison/meta) */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
          <div className="text-[13px] text-slate-muted">Total Peserta Sesi</div>
          <div className="mt-2 font-headline text-[28px] font-semibold leading-none text-light-on-surface tabular-nums">
            {kpi.totalParticipants}
          </div>
          <div className="mt-2 text-[12px] text-slate-muted tabular-nums">
            {kpi.gradedCount} selesai dinilai final
          </div>
        </div>

        <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
          <div className="text-[13px] text-slate-muted">Tingkat Kelulusan</div>
          <div className="mt-2 font-headline text-[28px] font-semibold leading-none text-royal-blue tabular-nums">
            {formatPercent(kpi.passRate)}
          </div>
          <div className="mt-2 text-[12px] text-slate-muted tabular-nums">
            {kpi.passedCount} dari {kpi.gradedCount} peserta lulus KKM
          </div>
        </div>

        <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
          <div className="text-[13px] text-slate-muted">Menunggu Koreksi Essay</div>
          <div
            className={cn(
              'mt-2 font-headline text-[28px] font-semibold leading-none tabular-nums',
              kpi.waitingEssay > 0 ? 'text-amber' : 'text-light-on-surface'
            )}
          >
            {kpi.waitingEssay}
          </div>
          <div className="mt-2 text-[12px] text-slate-muted">
            {kpi.waitingEssay > 0
              ? 'Perlu penilaian manual dosen'
              : 'Seluruh antrean telah dinilai'}
          </div>
        </div>

        <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
          <div className="text-[13px] text-slate-muted">Insiden Pelanggaran</div>
          <div
            className={cn(
              'mt-2 font-headline text-[28px] font-semibold leading-none tabular-nums',
              kpi.totalViolations > 0 ? 'text-rose' : 'text-emerald'
            )}
          >
            {kpi.totalViolations}
          </div>
          <div className="mt-2 text-[12px] text-slate-muted">
            Total strike tercatat pada filter ini
          </div>
        </div>
      </section>

      {/* Main Chart (2/3 width) + Weak Topic Summary List (1/3 width) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="print-break-avoid lg:col-span-8 rounded-md border border-light-outline bg-light-surface-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline pb-4">
            <div>
              <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
                Rata-rata Penguasaan per Topik Matematika
              </h2>
              <p className="text-[12px] text-slate-muted">
                Topik dengan rata-rata di bawah 60% disorot merah untuk evaluasi
                pengajaran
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

        <div className="print-break-avoid lg:col-span-4 rounded-md border border-light-outline bg-light-surface-card p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Prioritas Evaluasi Materi
            </h2>
            <p className="mt-0.5 text-[12px] text-slate-muted">
              Urutan topik dari capaian terendah ke tertinggi
            </p>

            <div className="mt-4 flex flex-col gap-3">
              {[...topicAverages]
                .sort((a, b) => a.average - b.average)
                .map((item) => {
                  const isWeak = item.average < 60;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded border border-light-outline bg-light-surface px-3.5 py-2.5"
                    >
                      <div>
                        <div className="text-[13px] font-medium text-light-on-surface">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-muted tabular-nums">
                          {item.count} sampel peserta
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
                    </div>
                  );
                })}
            </div>
          </div>

          <div className="rounded border border-light-outline bg-light-surface p-3.5 text-[12px] leading-relaxed text-slate-muted">
            Klik baris mahasiswa di tabel bawah untuk membuka Radar Chart individu
            atau meninjau jawaban koreksi Essay.
          </div>
        </div>
      </section>

      {/* Tabel Performa Mahasiswa */}
      <section className="overflow-hidden rounded-md border border-light-outline bg-light-surface-card">
        <div className="border-b border-light-outline px-6 py-4 flex items-center justify-between">
          <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
            Daftar Performa &amp; Status Peserta
          </h2>
          <span className="font-mono text-[12px] text-slate-muted tabular-nums">
            {filteredAttempts.length} baris
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-light-outline bg-light-surface text-[12px] font-medium text-slate-muted">
                <th className="px-6 py-3">Mahasiswa</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3">Paket Ujian</th>
                <th className="px-4 py-3 text-right">Nilai Akhir</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Catatan Topik Lemah</th>
                <th className="px-4 py-3 text-right">Strike</th>
                <th className="no-print px-6 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline">
              {filteredAttempts.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-6 py-8 text-center text-[14px] text-slate-muted"
                  >
                    Tidak ada data peserta yang cocok dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filteredAttempts.map((row) => (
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
                            'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                            row.isPassed
                              ? 'bg-soft-emerald text-on-soft-emerald'
                              : 'bg-soft-rose text-on-soft-rose'
                          )}
                        >
                          {row.isPassed ? 'Lulus' : 'Tidak Lulus'}
                        </span>
                      ) : row.status === 'waiting_grading' ? (
                        <span className="rounded-full bg-soft-amber px-2.5 py-0.5 text-[11px] font-medium text-on-soft-amber">
                          Menunggu Koreksi
                        </span>
                      ) : row.status === 'locked' ? (
                        <span className="rounded-full bg-soft-rose px-2.5 py-0.5 text-[11px] font-medium text-on-soft-rose">
                          Sesi Terkunci
                        </span>
                      ) : (
                        <span className="rounded-full bg-soft-blue px-2.5 py-0.5 text-[11px] font-medium text-on-soft-blue">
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
                              Kurang di: {wt.name}
                            </span>
                          ))}
                        </div>
                      ) : row.status === 'graded' ? (
                        <span className="text-[12px] text-slate-muted">
                          Seluruh topik &ge; 60%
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
                          className="inline-flex items-center gap-1 rounded border border-light-outline bg-light-surface px-2.5 py-1 text-[12px] font-medium text-royal-blue hover:bg-soft-blue"
                        >
                          <span>Lihat Rapor</span>
                          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </Link>
                      ) : row.status === 'waiting_grading' ? (
                        <Link
                          href={`/teacher/grading/${row.id}`}
                          className="inline-flex items-center gap-1 rounded bg-royal-blue px-2.5 py-1 text-[12px] font-medium text-white hover:bg-royal-blue-hover"
                        >
                          <span>Koreksi Essay</span>
                        </Link>
                      ) : (
                        <Link
                          href={`/teacher/exams/${row.examId}/monitor`}
                          className="inline-flex items-center gap-1 rounded border border-light-outline bg-light-surface px-2.5 py-1 text-[12px] font-medium text-light-on-surface hover:bg-light-surface-variant"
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
