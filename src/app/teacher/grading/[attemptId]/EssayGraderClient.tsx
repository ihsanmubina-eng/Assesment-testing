'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Save } from 'lucide-react';
import { FormulaImage } from '@/components/exam/FormulaImage';
import { cn, formatScore } from '@/lib/utils';

interface EssayItem {
  questionId: number;
  orderNumber: number;
  topicName: string;
  weight: number;
  questionText: string;
  imagePath: string | null;
  essayRubric: string;
  studentAnswerText: string;
  earnedScore: number | null;
  teacherNote: string;
}

export function EssayGraderClient({
  attemptId,
  userId,
  status,
  pgEarned,
  maxPossibleScore,
  passingGrade,
  items,
  nextPendingAttempt = null,
}: {
  attemptId: number;
  userId: number;
  status: string;
  pgEarned: number;
  maxPossibleScore: number;
  passingGrade: number;
  items: EssayItem[];
  nextPendingAttempt?: { id: number; studentName: string } | null;
}) {
  const router = useRouter();
  const [activeIdx, setActiveIdx] = useState(0);
  const [scores, setScores] = useState<Record<number, number | null>>(() =>
    Object.fromEntries(items.map((it) => [it.questionId, it.earnedScore]))
  );
  const [notes, setNotes] = useState<Record<number, string>>(() =>
    Object.fromEntries(items.map((it) => [it.questionId, it.teacherNote]))
  );
  const [savingScore, setSavingScore] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (!isDirty || finalizing) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty, finalizing]);

  const currentItem = items[activeIdx];
  const allScored = items.every(
    (it) => scores[it.questionId] !== null && scores[it.questionId] !== undefined
  );

  const essaySum = items.reduce(
    (acc, it) => acc + (scores[it.questionId] ?? 0),
    0
  );
  const projectedPct =
    maxPossibleScore > 0
      ? Math.round(((pgEarned + essaySum) / maxPossibleScore) * 1000) / 10
      : 0;

  async function handleSaveQuestionScore(advanceNext: boolean) {
    if (!currentItem) return;
    const val = scores[currentItem.questionId];
    if (val === null || val === undefined || Number.isNaN(val)) {
      setFeedbackMsg('Masukkan angka skor terlebih dahulu.');
      return;
    }

    setSavingScore(true);
    setFeedbackMsg(null);

    const res = await fetch(`/api/teacher/grading/${attemptId}/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        questionId: currentItem.questionId,
        earnedScore: val,
        teacherNote: notes[currentItem.questionId] ?? '',
      }),
    });

    const json = await res.json();
    setSavingScore(false);

    if (!res.ok) {
      setFeedbackMsg(json?.error || 'Gagal menyimpan skor');
      return;
    }

    setIsDirty(false);
    setFeedbackMsg('Skor soal berhasil disimpan.');
    if (advanceNext && activeIdx < items.length - 1) {
      setActiveIdx(activeIdx + 1);
      setFeedbackMsg(null);
    }
  }

  async function handleFinalizeAll(goToNextPending = false) {
    if (!allScored || finalizing) return;
    setFinalizing(true);
    setFeedbackMsg(null);

    // Pastikan seluruh skor soal Essay yang sudah diisi tersimpan sebelum finalisasi
    for (const item of items) {
      const scoreVal = scores[item.questionId];
      if (scoreVal === null || scoreVal === undefined) continue;
      const saveRes = await fetch(`/api/teacher/grading/${attemptId}/score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: item.questionId,
          earnedScore: scoreVal,
          teacherNote: notes[item.questionId] ?? '',
        }),
      });
      if (!saveRes.ok) {
        const saveJson = await saveRes.json().catch(() => ({}));
        setFeedbackMsg(saveJson?.error || 'Gagal menyimpan salah satu skor soal.');
        setFinalizing(false);
        return;
      }
    }

    const res = await fetch(`/api/teacher/grading/${attemptId}/finalize`, {
      method: 'POST',
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedbackMsg(json?.error || 'Gagal memfinalisasi nilai');
      setFinalizing(false);
      return;
    }

    setIsDirty(false);
    if (goToNextPending && nextPendingAttempt) {
      router.push(`/teacher/grading/${nextPendingAttempt.id}`);
    } else {
      router.push(`/teacher/students/${userId}/reports/${attemptId}?from=grading`);
    }
    router.refresh();
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-md border border-light-outline bg-light-surface-card p-8 text-center">
        <p className="text-[14px] text-slate-muted">
          Paket ujian ini tidak memiliki soal bertipe Essay.
        </p>
        <Link
          href="/teacher/grading"
          className="inline-flex h-9 items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3.5 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          <span>Kembali ke Antrean Koreksi</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Top Progress & Finalize Bar */}
      <div className="flex flex-col gap-3 rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <Link
            href="/teacher/grading"
            className="inline-flex h-9 items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>Antrean Koreksi</span>
          </Link>

          <div className="flex flex-wrap items-center gap-1.5">
            {items.map((it, idx) => {
              const scored =
                scores[it.questionId] !== null &&
                scores[it.questionId] !== undefined;
              return (
                <button
                  key={it.questionId}
                  type="button"
                  onClick={() => {
                    setActiveIdx(idx);
                    setFeedbackMsg(null);
                  }}
                  className={cn(
                    'h-9 rounded border px-3 font-mono text-[12px] font-medium tabular-nums transition-colors duration-state-change',
                    idx === activeIdx
                      ? 'border-royal-blue bg-royal-blue text-white'
                      : scored
                      ? 'border-emerald/40 bg-soft-emerald text-on-soft-emerald'
                      : 'border-light-outline bg-white text-slate-muted'
                  )}
                >
                  Essay #{idx + 1} (No.{it.orderNumber})
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between xl:justify-end sm:gap-4">
          <div className="text-left sm:text-right font-mono text-[12px] tabular-nums">
            <div className="font-semibold text-light-on-surface">
              Estimasi Nilai Akhir: {formatScore(projectedPct)}%
            </div>
            <div className="text-slate-muted">
              PG {formatScore(pgEarned)} + Essay {formatScore(essaySum)} /{' '}
              {formatScore(maxPossibleScore)} (KKM {passingGrade}%)
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              disabled={!allScored || finalizing}
              onClick={() => void handleFinalizeAll(false)}
              className="inline-flex h-10 w-full sm:w-auto items-center justify-center gap-2 rounded bg-emerald px-4 text-[13px] font-medium text-white hover:opacity-95 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 transition-colors duration-state-change"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                {finalizing
                  ? 'Memfinalisasi...'
                  : status === 'graded'
                  ? 'Perbarui Nilai Final'
                  : 'Finalisasi & Lihat Rapor'}
              </span>
            </button>

            {nextPendingAttempt && (
              <button
                type="button"
                disabled={!allScored || finalizing}
                onClick={() => void handleFinalizeAll(true)}
                title={`Lanjut ke ${nextPendingAttempt.studentName}`}
                className="inline-flex h-10 w-full sm:w-auto items-center justify-center gap-1.5 rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 transition-colors duration-state-change"
              >
                <span>Finalisasi &amp; Lanjut Berikutnya</span>
                <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Split 2-Column Grading Workspace (Layar 11) */}
      {currentItem && (
        <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-12">
          {/* Left Column: Formula + Question + Student Answer */}
          <div className="lg:col-span-7 rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-6 flex flex-col gap-4 sm:gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline pb-3">
              <div className="flex items-center gap-2">
                <span className="rounded bg-soft-blue px-2.5 py-0.5 font-mono text-[12px] font-medium text-on-soft-blue">
                  Soal No. {currentItem.orderNumber}
                </span>
                <span className="rounded bg-light-surface-variant px-2.5 py-0.5 text-[12px] text-light-on-surface-variant">
                  {currentItem.topicName}
                </span>
              </div>
              <span className="font-mono text-[12px] font-semibold text-light-on-surface tabular-nums">
                Bobot Maks: {currentItem.weight} poin
              </span>
            </div>

            {currentItem.imagePath && (
              <FormulaImage src={currentItem.imagePath} />
            )}

            <div className="whitespace-pre-line text-[15px] leading-relaxed text-light-on-surface">
              {currentItem.questionText}
            </div>

            <div className="border-t border-light-outline pt-4">
              <div className="text-[12px] font-semibold text-slate-muted">
                Jawaban Mahasiswa:
              </div>
              <div className="mt-2 min-h-[140px] whitespace-pre-line rounded border border-light-outline bg-light-surface p-4 font-body text-[14px] leading-relaxed text-light-on-surface">
                {currentItem.studentAnswerText.trim() || (
                  <span className="text-slate-muted">
                    (Mahasiswa tidak mengisi jawaban pada nomor ini)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Teacher Rubric + Quick Score + Note */}
          <div className="lg:col-span-5 rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-6 flex flex-col gap-5">
            <div>
              <h3 className="font-headline text-[16px] font-semibold text-light-on-surface">
                Panduan Rubrik &amp; Pemberian Skor
              </h3>
              <div className="mt-2 rounded border border-light-outline bg-light-surface p-3.5 text-[13px] leading-relaxed text-light-on-surface-variant">
                {currentItem.essayRubric}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-[13px] font-medium text-light-on-surface">
                  Skor Diberikan (0 – {currentItem.weight})
                </label>
                <span className="font-mono text-[12px] text-royal-blue tabular-nums">
                  Maks {currentItem.weight}
                </span>
              </div>

              <input
                type="number"
                min={0}
                max={currentItem.weight}
                step="0.5"
                value={scores[currentItem.questionId] ?? ''}
                onChange={(e) => {
                  const v = e.target.value;
                  setIsDirty(true);
                  setScores((prev) => ({
                    ...prev,
                    [currentItem.questionId]:
                      v === ''
                        ? null
                        : Math.min(currentItem.weight, Math.max(0, Number(v))),
                  }));
                }}
                placeholder={`0 sampai ${currentItem.weight}`}
                className="mt-1.5 h-11 w-full rounded border border-light-outline-strong px-3.5 font-mono text-[16px] font-semibold tabular-nums"
              />

              {/* Quick Score Presets */}
              <div className="mt-2.5 grid grid-cols-5 gap-1.5">
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const preset =
                    Math.round(currentItem.weight * ratio * 10) / 10;
                  const active = scores[currentItem.questionId] === preset;
                  return (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => {
                        setIsDirty(true);
                        setScores((prev) => ({
                          ...prev,
                          [currentItem.questionId]: preset,
                        }));
                      }}
                      className={cn(
                        'h-9 rounded border font-mono text-[12px] font-medium tabular-nums transition-colors duration-state-change',
                        active
                          ? 'border-royal-blue bg-soft-blue text-on-soft-blue'
                          : 'border-light-outline bg-light-surface text-light-on-surface-variant hover:bg-light-surface-variant'
                      )}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-light-on-surface">
                Catatan Koreksi untuk Mahasiswa (Opsional)
              </label>
              <textarea
                rows={3}
                value={notes[currentItem.questionId] ?? ''}
                onChange={(e) =>
                  setNotes((prev) => ({
                    ...prev,
                    [currentItem.questionId]: e.target.value,
                  }))
                }
                placeholder="Catatan umpan balik pada langkah penyelesaian..."
                className="mt-1.5 w-full rounded border border-light-outline-strong p-3 text-[13px]"
              />
            </div>

            {feedbackMsg && (
              <div className="rounded border border-light-outline bg-light-surface px-3 py-2 text-[12px] font-medium text-royal-blue">
                {feedbackMsg}
              </div>
            )}

            <div className="mt-auto flex flex-col gap-2 border-t border-light-outline pt-4 sm:flex-row sm:items-center">
              <button
                type="button"
                disabled={savingScore}
                onClick={() => void handleSaveQuestionScore(false)}
                className="inline-flex h-10 w-full sm:w-auto items-center justify-center gap-1.5 rounded border border-light-outline bg-light-surface px-4 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant"
              >
                <Save className="h-4 w-4" strokeWidth={1.5} />
                <span>Simpan Skor</span>
              </button>

              {activeIdx < items.length - 1 && (
                <button
                  type="button"
                  disabled={savingScore}
                  onClick={() => void handleSaveQuestionScore(true)}
                  className="inline-flex h-10 w-full sm:flex-1 items-center justify-center rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover"
                >
                  Simpan &amp; Lanjut Soal Berikutnya
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
