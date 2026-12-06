'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  Info,
  Printer,
  RefreshCw,
} from 'lucide-react';
import {
  TopicRadarChart,
  YearlyTrendLineChart,
} from '@/components/charts/CompetencyCharts';
import { cn, formatDateTimeId, formatScore } from '@/lib/utils';

interface ReportProfileProps {
  data: NonNullable<Awaited<ReturnType<typeof import('@/lib/report-loader').loadReportData>>>;
  backHref: string;
  backLabel: string;
  secondaryBackHref?: string;
  secondaryBackLabel?: string;
  bannerMessage?: string | null;
  canRegenerateAi?: boolean;
  reportSwitchPrefix: string;
}

export function ReportProfileClient({
  data,
  backHref,
  backLabel,
  secondaryBackHref,
  secondaryBackLabel,
  bannerMessage = null,
  canRegenerateAi = false,
  reportSwitchPrefix,
}: ReportProfileProps) {
  const [activeChartTab, setActiveChartTab] = useState<'radar' | 'trend'>('radar');
  const [selectedTrendTopic, setSelectedTrendTopic] = useState<string>('ALL');
  const [aiState, setAiState] = useState(data.aiFeedback);
  const [regenerating, setRegenerating] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  const trendSeries = data.yearlyTrend.map((pt) =>
    selectedTrendTopic === 'ALL'
      ? pt.finalPercentage
      : pt.topicPercentages[selectedTrendTopic] ?? pt.finalPercentage
  );

  async function handleRegenerateAi() {
    setRegenerating(true);
    try {
      const res = await fetch(`/api/attempts/${data.attempt.id}/ai-status`, {
        method: 'POST',
      });
      const json = await res.json();
      if (res.ok && json.feedback) {
        setAiState({
          status: json.feedback.status,
          provider: json.feedback.provider,
          summaryText: json.feedback.summaryText ?? '',
          weakTopics: Array.isArray(json.feedback.weakTopics)
            ? json.feedback.weakTopics
            : [],
          recommendations: Array.isArray(json.feedback.recommendations)
            ? json.feedback.recommendations
            : [],
        });
      }
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {bannerMessage && (
        <div className="no-print flex items-center gap-2.5 rounded-md border border-emerald/30 bg-soft-emerald/60 px-4 py-3 text-[13px] font-medium text-on-soft-emerald">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald" strokeWidth={1.75} />
          <span>{bannerMessage}</span>
        </div>
      )}

      {/* Top Bar Actions (Hidden on print) */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={backHref}
            className="inline-flex h-10 items-center gap-2 rounded border border-light-outline bg-light-surface-card px-3.5 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>{backLabel}</span>
          </Link>
          {secondaryBackHref && secondaryBackLabel && (
            <Link
              href={secondaryBackHref}
              className="inline-flex h-10 items-center rounded border border-light-outline bg-light-surface px-3.5 text-[13px] font-medium text-light-on-surface-variant hover:bg-light-surface-variant transition-colors duration-state-change"
            >
              {secondaryBackLabel}
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.availableReports.length > 1 && (
            <div className="flex items-center gap-1 rounded border border-light-outline bg-light-surface-card p-1">
              {data.availableReports.map((rep) => (
                <Link
                  key={rep.attemptId}
                  href={`${reportSwitchPrefix}/${rep.attemptId}`}
                  className={cn(
                    'rounded px-2.5 py-1 font-mono text-[12px] font-medium tabular-nums transition-colors duration-state-change',
                    rep.attemptId === data.attempt.id
                      ? 'bg-royal-blue text-white'
                      : 'text-slate-muted hover:bg-light-surface-variant hover:text-light-on-surface'
                  )}
                >
                  {rep.year}
                </Link>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[40px] flex-1 sm:flex-none items-center justify-center gap-2 rounded bg-royal-blue px-4 py-2 text-[13px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
          >
            <Printer className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>Unduh Rapor PDF</span>
          </button>
        </div>
      </div>

      {/* Official Print Header (Only visible in PDF / Print) */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-4">
        <div className="font-headline text-[20px] font-semibold text-slate-900">
          LAPORAN CAPAIAN KOMPETENSI MATEMATIKA TAHUNAN — ASESMENMTK
        </div>
        <div className="mt-1 text-[12px] text-slate-600">
          {data.exam.periodName} · Dicetak resmi dari sistem evaluasi akademik
        </div>
      </div>

      {/* Hero Rapor Card */}
      <section className="print-break-avoid rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-6">
        <div className="flex flex-col gap-5 sm:gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-light-surface-variant px-2.5 py-1 font-mono text-[12px] font-medium text-light-on-surface-variant tabular-nums">
                Periode {data.exam.year}
              </span>
              <span
                className={cn(
                  'rounded-full px-3 py-1 text-[12px] font-semibold',
                  data.attempt.isPassed
                    ? 'bg-soft-emerald text-on-soft-emerald'
                    : 'bg-soft-rose text-on-soft-rose'
                )}
              >
                {data.attempt.isPassed ? 'Lulus Kompetensi' : 'Tidak Lulus'}
              </span>
            </div>

            <h2 className="mt-3 font-headline text-[19px] sm:text-[22px] font-semibold text-light-on-surface">
              {data.exam.title}
            </h2>
            <p className="mt-1 text-[13px] sm:text-[14px] text-slate-muted">
              {data.student.name} · NIM{' '}
              <span className="font-mono tabular-nums">
                {data.student.identityNumber}
              </span>{' '}
              · Kelas {data.student.className} ({data.student.departmentName})
            </p>
            <p className="mt-1 text-[12px] text-slate-muted">
              Waktu pengumpulan: {formatDateTimeId(data.attempt.submittedAt)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-4 lg:min-w-[440px]">
            <div className="rounded border border-light-outline bg-light-surface p-3.5">
              <div className="text-[12px] text-slate-muted">Nilai Akhir</div>
              <div className="mt-1 font-headline text-[26px] font-semibold leading-none text-royal-blue tabular-nums">
                {formatScore(data.attempt.finalPercentage)}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums">
                <span className="text-slate-muted">KKM {data.exam.passingGrade}</span>
                {data.yearDelta && (
                  <span
                    className={cn(
                      'font-medium',
                      data.yearDelta.diff >= 0 ? 'text-emerald' : 'text-rose'
                    )}
                  >
                    {data.yearDelta.diff >= 0 ? '+' : ''}
                    {formatScore(data.yearDelta.diff)} vs {data.yearDelta.prevYear}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded border border-light-outline bg-light-surface p-3.5">
              <div className="text-[12px] text-slate-muted">
                {data.attempt.pgMax > 0 ? 'Skor PG' : 'Total Poin'}
              </div>
              <div className="mt-1 font-headline text-[20px] font-semibold leading-none text-light-on-surface tabular-nums">
                {data.attempt.pgMax > 0 ? (
                  <>
                    {formatScore(data.attempt.pgEarned)}
                    <span className="text-[13px] font-normal text-slate-muted">
                      /{formatScore(data.attempt.pgMax)}
                    </span>
                  </>
                ) : (
                  <>
                    {formatScore(data.attempt.totalEarnedScore)}
                    <span className="text-[13px] font-normal text-slate-muted">
                      /{formatScore(data.attempt.maxPossibleScore)}
                    </span>
                  </>
                )}
              </div>
              <div className="mt-1 text-[11px] text-slate-muted">
                {data.attempt.pgMax > 0 ? 'Otomatis' : 'Rekap Arsip'}
              </div>
            </div>

            <div className="rounded border border-light-outline bg-light-surface p-3.5">
              <div className="text-[12px] text-slate-muted">Skor Essay</div>
              <div className="mt-1 font-headline text-[20px] font-semibold leading-none text-light-on-surface tabular-nums">
                {data.attempt.essayMax > 0 ? (
                  <>
                    {formatScore(data.attempt.essayEarned)}
                    <span className="text-[13px] font-normal text-slate-muted">
                      /{formatScore(data.attempt.essayMax)}
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </div>
              <div className="mt-1 text-[11px] text-slate-muted">
                {data.attempt.essayMax > 0 ? 'Koreksi Dosen' : 'Full PG'}
              </div>
            </div>

            <div className="rounded border border-light-outline bg-light-surface p-3.5">
              <div className="text-[12px] text-slate-muted">Pelanggaran</div>
              <div
                className={cn(
                  'mt-1 font-headline text-[20px] font-semibold leading-none tabular-nums',
                  data.attempt.violationCount > 0 ? 'text-rose' : 'text-emerald'
                )}
              >
                {data.attempt.violationCount}x
              </div>
              <div className="mt-1 text-[11px] text-slate-muted">Catatan CBT</div>
            </div>
          </div>
        </div>
      </section>

      {/* Dual-View Chart + Topic Proficiency Breakdown */}
      <section className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-12">
        {/* Main Chart Card (2/3 width per unslop tokens) */}
        <div className="print-break-avoid lg:col-span-7 rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between border-b border-light-outline pb-4">
            <div>
              <h3 className="font-headline text-[16px] font-semibold text-light-on-surface">
                Peta Penguasaan Topik &amp; Tren Nilai
              </h3>
              <p className="text-[12px] text-slate-muted">
                {activeChartTab === 'radar'
                  ? 'Perbandingan penguasaan tiap topik terhadap rata-rata kelas'
                  : 'Perkembangan capaian nilai lintas tahun asesmen'}
              </p>
            </div>

            <div className="no-print grid w-full grid-cols-2 rounded border border-light-outline bg-light-surface p-1 sm:inline-flex sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveChartTab('radar')}
                className={cn(
                  'rounded px-2.5 sm:px-3 py-1.5 text-[12px] font-medium transition-colors duration-state-change',
                  activeChartTab === 'radar'
                    ? 'bg-light-surface-card text-royal-blue shadow-sm'
                    : 'text-slate-muted hover:text-light-on-surface'
                )}
              >
                Peta Topik (Radar)
              </button>
              <button
                type="button"
                onClick={() => setActiveChartTab('trend')}
                className={cn(
                  'rounded px-2.5 sm:px-3 py-1.5 text-[12px] font-medium transition-colors duration-state-change',
                  activeChartTab === 'trend'
                    ? 'bg-light-surface-card text-royal-blue shadow-sm'
                    : 'text-slate-muted hover:text-light-on-surface'
                )}
              >
                Tren Tahunan (Line)
              </button>
            </div>
          </div>

          {activeChartTab === 'radar' ? (
            data.topicBreakdown.length > 0 ? (
              <TopicRadarChart
                labels={data.topicBreakdown.map((t) => t.name)}
                studentScores={data.topicBreakdown.map((t) => t.percentage)}
                cohortAverages={data.topicBreakdown.map((t) => t.cohortAverage)}
              />
            ) : (
              <div className="py-12 text-center text-[14px] text-slate-muted">
                Belum ada rincian topik untuk ditampilkan.
              </div>
            )
          ) : (
            <div className="flex flex-col gap-3">
              <div className="no-print flex items-center justify-end gap-2">
                <label
                  htmlFor="trend-topic-filter"
                  className="text-[12px] text-slate-muted"
                >
                  Filter Topik:
                </label>
                <select
                  id="trend-topic-filter"
                  value={selectedTrendTopic}
                  onChange={(e) => setSelectedTrendTopic(e.target.value)}
                  className="h-8 rounded border border-light-outline bg-white px-2.5 text-[12px] text-light-on-surface focus:border-royal-blue focus:outline-none"
                >
                  <option value="ALL">Nilai Akhir Keseluruhan</option>
                  {data.topicBreakdown.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <YearlyTrendLineChart
                years={data.yearlyTrend.map((pt) => `Tahun ${pt.year}`)}
                scores={trendSeries}
                passingGrade={data.exam.passingGrade}
              />

              {data.yearlyTrend.length <= 1 && (
                <div className="flex items-start gap-2.5 rounded border border-light-outline bg-light-surface p-3 text-[12px] text-light-on-surface-variant">
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0 text-royal-blue"
                    strokeWidth={1.5}
                  />
                  <span>
                    Titik tahun {data.exam.year} merupakan baseline awal Anda. Garis
                    tren perkembangan longitudinal akan terbentuk otomatis mulai
                    periode asesmen tahun berikutnya.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Narrow Ranked Topic List (1/3 width per unslop rule: second block is a list with thin bars, not another chart) */}
        <div className="print-break-avoid lg:col-span-5 rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-6 flex flex-col gap-4">
          <div className="border-b border-light-outline pb-4">
            <h3 className="font-headline text-[16px] font-semibold text-light-on-surface">
              Rincian Penguasaan per Topik
            </h3>
            <p className="text-[12px] text-slate-muted">
              Baik (&ge;80%) · Cukup (60–79,9%) · Kurang (&lt;60%)
            </p>
          </div>

          <div className="flex flex-col gap-4">
            {data.topicBreakdown.map((t) => {
              const badgeStyle =
                t.proficiencyLevel === 'baik'
                  ? 'bg-soft-emerald text-on-soft-emerald'
                  : t.proficiencyLevel === 'cukup'
                  ? 'bg-soft-blue text-on-soft-blue'
                  : 'bg-soft-rose text-on-soft-rose';

              const barColor =
                t.proficiencyLevel === 'baik'
                  ? 'bg-emerald'
                  : t.proficiencyLevel === 'cukup'
                  ? 'bg-royal-blue'
                  : 'bg-rose';

              const levelLabel =
                t.proficiencyLevel === 'baik'
                  ? 'Baik'
                  : t.proficiencyLevel === 'cukup'
                  ? 'Cukup'
                  : 'Kurang';

              return (
                <div key={t.topicId} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-light-on-surface">
                      {t.name}
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-medium ${badgeStyle}`}
                      >
                        {levelLabel}
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                        {formatScore(t.percentage)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-light-surface-variant">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${Math.min(100, Math.max(2, t.percentage))}%` }}
                    />
                  </div>
                  <div className="flex justify-between font-mono text-[11px] text-slate-muted tabular-nums">
                    <span>
                      Poin: {formatScore(t.earnedScore)}/{formatScore(t.maxScore)}
                    </span>
                    <span>Rata-rata kelas: {formatScore(t.cohortAverage)}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Kartu Saran Belajar AI (Cached Permanently in DB) */}
      <section className="print-break-avoid rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded bg-soft-blue text-royal-blue">
              <BookOpenCheck className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="font-headline text-[16px] font-semibold text-light-on-surface">
                Rekomendasi &amp; Rencana Belajar Personal
              </h3>
              <p className="text-[12px] text-slate-muted">
                Disusun berdasarkan peta topik Anda · Sumber:{' '}
                <span className="font-mono">
                  {aiState?.provider === 'gemini'
                    ? 'Gemini 2.5 Flash (Tersimpan)'
                    : aiState?.provider === 'groq'
                    ? 'Llama 3 Groq (Tersimpan)'
                    : 'Kurikulum Terstruktur (Tersimpan)'}
                </span>
              </p>
            </div>
          </div>

          {canRegenerateAi && (
            <button
              type="button"
              disabled={regenerating}
              onClick={handleRegenerateAi}
              className="no-print inline-flex min-h-[36px] items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3 py-1.5 text-[12px] font-medium text-light-on-surface hover:bg-light-surface-variant disabled:opacity-50"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', regenerating && 'animate-spin')}
                strokeWidth={1.5}
              />
              <span>{regenerating ? 'Memperbarui...' : 'Regenerate Saran AI'}</span>
            </button>
          )}
        </div>

        {aiState ? (
          <div className="mt-4 flex flex-col gap-4">
            {aiState.weakTopics.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-medium text-slate-muted">
                  Fokus penguatan utama (&lt;60%):
                </span>
                {aiState.weakTopics.map((wt) => (
                  <span
                    key={wt.topic_id}
                    className="rounded bg-soft-rose px-2.5 py-1 text-[12px] font-medium text-on-soft-rose tabular-nums"
                  >
                    {wt.name} ({formatScore(wt.percentage)}%)
                  </span>
                ))}
              </div>
            )}

            <p className="text-[14px] leading-relaxed text-light-on-surface">
              {aiState.summaryText}
            </p>

            <div className="rounded border border-light-outline bg-light-surface p-4">
              <div className="text-[13px] font-semibold text-light-on-surface">
                Langkah Belajar yang Disarankan
              </div>
              <ol className="mt-2.5 flex flex-col gap-2.5">
                {aiState.recommendations.map((rec, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-[14px] leading-relaxed text-light-on-surface-variant"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-soft-blue font-mono text-[11px] font-semibold text-on-soft-blue tabular-nums">
                      {idx + 1}
                    </span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        ) : (
          <div className="mt-4 text-[14px] text-slate-muted">
            Saran belajar sedang disiapkan untuk sesi ini.
          </div>
        )}
      </section>

      {/* Mode Pembahasan Jawaban & Catatan Koreksi Essay */}
      {data.answerReview.length > 0 && (
        <section className="rounded-md border border-light-outline bg-light-surface-card overflow-hidden">
          <button
            type="button"
            onClick={() => setReviewOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-3 px-4 py-4 sm:px-6 text-left hover:bg-light-surface/60 transition-colors duration-state-change"
          >
            <div>
              <h3 className="font-headline text-[16px] font-semibold text-light-on-surface">
                Pembahasan Jawaban &amp; Catatan Koreksi ({data.answerReview.length} Soal)
              </h3>
              <p className="text-[12px] text-slate-muted">
                Lihat rincian jawaban tiap soal, kunci benar Pilihan Ganda, serta umpan balik Essay dari dosen
              </p>
            </div>
            <ChevronDown
              className={cn(
                'h-5 w-5 text-slate-muted transition-transform duration-state-change',
                reviewOpen && 'rotate-180'
              )}
              strokeWidth={1.5}
            />
          </button>

          {reviewOpen && (
            <div className="divide-y divide-light-outline border-t border-light-outline">
              {data.answerReview.map((item, idx) => (
                <div key={item.questionId} className="p-5 sm:px-6 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-light-surface-variant px-2 py-0.5 font-mono text-[12px] font-semibold tabular-nums">
                        No. {idx + 1}
                      </span>
                      <span className="rounded bg-light-surface px-2 py-0.5 text-[12px] text-slate-muted border border-light-outline">
                        {item.topicName}
                      </span>
                      <span className="text-[12px] text-slate-muted">
                        {item.type === 'pg' ? 'Pilihan Ganda' : 'Essay'}
                      </span>
                    </div>
                    <span
                      className={cn(
                        'rounded px-2 py-0.5 font-mono text-[12px] font-semibold tabular-nums',
                        item.earnedScore >= item.weight
                          ? 'bg-soft-emerald text-on-soft-emerald'
                          : item.earnedScore > 0
                          ? 'bg-soft-amber text-on-soft-amber'
                          : 'bg-soft-rose text-on-soft-rose'
                      )}
                    >
                      {formatScore(item.earnedScore)}/{formatScore(item.weight)} poin
                    </span>
                  </div>

                  <p className="text-[14px] leading-relaxed text-light-on-surface">
                    {item.questionText}
                  </p>

                  {item.type === 'pg' ? (
                    <div className="flex flex-wrap items-center gap-4 text-[13px] font-mono">
                      <span className="text-light-on-surface-variant">
                        Jawaban Anda:{' '}
                        <strong className="text-light-on-surface">
                          {item.selectedOptionLabel ?? 'Kosong'}
                        </strong>
                      </span>
                      <span className="text-emerald">
                        Kunci Benar: <strong>{item.correctOptionLabel ?? '—'}</strong>
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 text-[13px]">
                      <div className="rounded border border-light-outline bg-light-surface p-3 whitespace-pre-line text-light-on-surface-variant">
                        <span className="block text-[11px] font-medium text-slate-muted mb-1">
                          Jawaban Anda
                        </span>
                        {item.essayAnswer?.trim() || '(Tidak dijawab)'}
                      </div>
                      {item.teacherNote && (
                        <div className="rounded border border-royal-blue/25 bg-soft-blue/50 p-3 text-on-soft-blue">
                          <span className="block text-[11px] font-semibold mb-0.5">
                            Catatan Koreksi Dosen
                          </span>
                          {item.teacherNote}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Bottom Navigation Bar (so users don't have to scroll back to top) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-light-outline pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={backHref}
            className="inline-flex h-10 items-center gap-2 rounded border border-light-outline bg-light-surface-card px-3.5 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            <span>{backLabel}</span>
          </Link>
          {secondaryBackHref && secondaryBackLabel && (
            <Link
              href={secondaryBackHref}
              className="inline-flex h-10 items-center rounded border border-light-outline bg-light-surface px-3.5 text-[13px] font-medium text-light-on-surface-variant hover:bg-light-surface-variant transition-colors duration-state-change"
            >
              {secondaryBackLabel}
            </Link>
          )}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-10 items-center gap-2 rounded border border-light-outline bg-light-surface-card px-4 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
        >
          <Printer className="h-4 w-4 text-royal-blue" strokeWidth={1.5} />
          <span>Unduh Rapor PDF</span>
        </button>
      </div>
    </div>
  );
}
