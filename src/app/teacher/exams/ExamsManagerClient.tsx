'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BookOpen, Pencil, Plus, Radio, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ExamItem {
  id: number;
  title: string;
  description: string | null;
  periodId: number;
  periodYear: number;
  creatorName: string;
  durationMinutes: number;
  passingGrade: number;
  maxViolations: number;
  violationAction: string;
  randomizeQuestions: boolean;
  randomizeOptions: boolean;
  showReviewAfterGraded: boolean;
  status: string;
  questionsCount: number;
  pgCount: number;
  essayCount: number;
  totalWeight: number;
  attemptsCount: number;
  targetClassIds: number[];
  targetClassNames: string[];
}

interface ExamsManagerProps {
  periods: Array<{ id: number; name: string; year: number; isActive: boolean }>;
  classes: Array<{ id: number; name: string; departmentCode: string }>;
  exams: ExamItem[];
}

const STATUS_BADGES: Record<string, { label: string; style: string }> = {
  draft: { label: 'Draft', style: 'bg-light-surface-variant text-slate-muted' },
  published: { label: 'Terpublikasi', style: 'bg-soft-blue text-on-soft-blue' },
  ongoing: { label: 'Berlangsung', style: 'bg-soft-emerald text-on-soft-emerald' },
  closed: { label: 'Ditutup', style: 'bg-soft-amber text-on-soft-amber' },
  archived: { label: 'Arsip', style: 'bg-light-surface-variant text-slate-muted' },
};

export function ExamsManagerClient({
  periods,
  classes,
  exams,
}: ExamsManagerProps) {
  const router = useRouter();
  const activePeriod = periods.find((p) => p.isActive) ?? periods[0];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExamId, setEditingExamId] = useState<number | null>(null);
  const [preflightExam, setPreflightExam] = useState<ExamItem | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [periodId, setPeriodId] = useState<number>(activePeriod?.id ?? 0);
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [passingGrade, setPassingGrade] = useState(70);
  const [maxViolations, setMaxViolations] = useState(3);
  const [violationAction, setViolationAction] = useState<'lock' | 'force_submit'>('lock');
  const [randomizeQuestions, setRandomizeQuestions] = useState(true);
  const [randomizeOptions, setRandomizeOptions] = useState(true);
  const [showReviewAfterGraded, setShowReviewAfterGraded] = useState(true);
  const [selectedClassIds, setSelectedClassIds] = useState<number[]>(
    classes[0] ? [classes[0].id] : []
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusLoadingId, setStatusLoadingId] = useState<number | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  function openCreateModal() {
    setEditingExamId(null);
    setTitle('');
    setDescription('');
    setPeriodId(activePeriod?.id ?? 0);
    setDurationMinutes(90);
    setPassingGrade(70);
    setMaxViolations(3);
    setViolationAction('lock');
    setRandomizeQuestions(true);
    setRandomizeOptions(true);
    setShowReviewAfterGraded(true);
    setSelectedClassIds(classes[0] ? [classes[0].id] : []);
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(ex: ExamItem) {
    setEditingExamId(ex.id);
    setTitle(ex.title);
    setDescription(ex.description ?? '');
    setPeriodId(ex.periodId);
    setDurationMinutes(ex.durationMinutes);
    setPassingGrade(ex.passingGrade);
    setMaxViolations(ex.maxViolations);
    setViolationAction(ex.violationAction === 'force_submit' ? 'force_submit' : 'lock');
    setRandomizeQuestions(ex.randomizeQuestions);
    setRandomizeOptions(ex.randomizeOptions);
    setShowReviewAfterGraded(ex.showReviewAfterGraded);
    setSelectedClassIds(ex.targetClassIds);
    setError(null);
    setModalOpen(true);
  }

  function toggleClassId(id: number) {
    setSelectedClassIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleQuickStatus(examId: number, nextStatus: 'ongoing' | 'closed') {
    setStatusNotice(null);
    setStatusLoadingId(examId);
    try {
      const res = await fetch(`/api/teacher/exams/${examId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusNotice(json?.error || 'Gagal memperbarui status paket ujian.');
      } else {
        setPreflightExam(null);
        router.refresh();
      }
    } finally {
      setStatusLoadingId(null);
    }
  }

  async function handleSaveExam(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const endpoint = editingExamId
        ? `/api/teacher/exams/${editingExamId}`
        : '/api/teacher/exams';
      const method = editingExamId ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          periodId,
          durationMinutes,
          passingGrade,
          maxViolations,
          violationAction,
          randomizeQuestions,
          randomizeOptions,
          showReviewAfterGraded,
          classIds: selectedClassIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || 'Gagal menyimpan paket ujian');
        setSaving(false);
        return;
      }
      setModalOpen(false);
      setSaving(false);
      if (!editingExamId && json.exam?.id) {
        router.push(`/teacher/exams/${json.exam.id}/questions`);
      }
      router.refresh();
    } catch {
      setError('Gagal menghubungi server');
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="text-[13px] text-slate-muted">
          Total <span className="font-mono font-medium text-light-on-surface">{exams.length}</span> paket ujian terdaftar
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex h-10 w-full sm:w-auto items-center justify-center gap-2 rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
          <span>Buat Paket Ujian Baru</span>
        </button>
      </div>

      {statusNotice && (
        <div className="rounded-md border border-rose/30 bg-soft-rose px-4 py-3 text-[13px] text-on-soft-rose">
          {statusNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {exams.map((ex) => {
          const badge = STATUS_BADGES[ex.status] ?? STATUS_BADGES.draft;
          return (
            <div
              key={ex.id}
              className="flex flex-col justify-between rounded-md border border-light-outline bg-light-surface-card p-5 sm:p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'rounded px-2.5 py-0.5 text-[12px] font-medium',
                      badge.style
                    )}
                  >
                    {badge.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                      Periode {ex.periodYear}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditModal(ex)}
                      title="Edit pengaturan paket ujian"
                      className="inline-flex h-7 items-center gap-1 rounded border border-light-outline bg-light-surface px-2 text-[11px] font-medium text-light-on-surface-variant hover:bg-light-surface-variant hover:text-light-on-surface"
                    >
                      <Pencil className="h-3 w-3" strokeWidth={1.5} />
                      <span>Atur</span>
                    </button>
                  </div>
                </div>

                <h2 className="mt-3 font-headline text-[18px] font-semibold text-light-on-surface">
                  {ex.title}
                </h2>
                {ex.description && (
                  <p className="mt-1 text-[13px] text-slate-muted line-clamp-2">
                    {ex.description}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {ex.targetClassNames.map((cnName) => (
                    <span
                      key={cnName}
                      className="rounded border border-light-outline bg-light-surface px-2 py-0.5 font-mono text-[11px] text-light-on-surface-variant"
                    >
                      {cnName}
                    </span>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-light-outline pt-4 text-center sm:grid-cols-4">
                  <div className="rounded bg-light-surface p-2">
                    <div className="text-[11px] text-slate-muted">Soal</div>
                    <div className="mt-0.5 font-mono text-[14px] font-semibold text-light-on-surface tabular-nums">
                      {ex.questionsCount}
                    </div>
                  </div>
                  <div className="rounded bg-light-surface p-2">
                    <div className="text-[11px] text-slate-muted">Durasi</div>
                    <div className="mt-0.5 font-mono text-[14px] font-semibold text-light-on-surface tabular-nums">
                      {ex.durationMinutes}m
                    </div>
                  </div>
                  <div className="rounded bg-light-surface p-2">
                    <div className="text-[11px] text-slate-muted">KKM</div>
                    <div className="mt-0.5 font-mono text-[14px] font-semibold text-light-on-surface tabular-nums">
                      {ex.passingGrade}
                    </div>
                  </div>
                  <div className="rounded bg-light-surface p-2">
                    <div className="text-[11px] text-slate-muted">Peserta</div>
                    <div className="mt-0.5 font-mono text-[14px] font-semibold text-light-on-surface tabular-nums">
                      {ex.attemptsCount}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <Link
                  href={`/teacher/exams/${ex.id}/questions`}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded bg-royal-blue px-3.5 text-[13px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
                >
                  <BookOpen className="h-4 w-4" strokeWidth={1.5} />
                  <span>Bank Soal</span>
                </Link>
                <Link
                  href={`/teacher/exams/${ex.id}/monitor`}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded border border-light-outline bg-light-surface px-3.5 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
                >
                  <Radio className="h-4 w-4 text-royal-blue" strokeWidth={1.5} />
                  <span>Monitor</span>
                </Link>
                {(ex.status === 'draft' || ex.status === 'published') && (
                  <button
                    type="button"
                    disabled={statusLoadingId === ex.id}
                    onClick={() => setPreflightExam(ex)}
                    className="inline-flex h-10 items-center justify-center rounded border border-emerald/30 bg-soft-emerald px-3 text-[13px] font-medium text-on-soft-emerald hover:bg-emerald/15 disabled:opacity-50"
                  >
                    Aktifkan
                  </button>
                )}
                {ex.status === 'ongoing' && (
                  <button
                    type="button"
                    disabled={statusLoadingId === ex.id}
                    onClick={() => void handleQuickStatus(ex.id, 'closed')}
                    className="inline-flex h-10 items-center justify-center rounded border border-amber/35 bg-soft-amber px-3 text-[13px] font-medium text-on-soft-amber hover:bg-amber/15 disabled:opacity-50"
                  >
                    Tutup Sesi
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pre-Flight Check Modal Sebelum Aktivasi Sesi */}
      {preflightExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-md border border-light-outline bg-light-surface-card p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-light-outline pb-3">
              <h2 className="font-headline text-[16px] sm:text-[17px] font-semibold text-light-on-surface">
                Pemeriksaan Sebelum Aktivasi Sesi
              </h2>
              <button
                type="button"
                onClick={() => setPreflightExam(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded hover:bg-light-surface-variant"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3 text-[13px]">
              <div className="font-medium text-light-on-surface">
                {preflightExam.title}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded border border-light-outline bg-light-surface p-3 font-mono text-[12px] tabular-nums">
                <div>
                  <span className="text-slate-muted">Jumlah soal:</span>{' '}
                  <span className="font-semibold text-light-on-surface">
                    {preflightExam.questionsCount} ({preflightExam.pgCount} PG, {preflightExam.essayCount} Essay)
                  </span>
                </div>
                <div>
                  <span className="text-slate-muted">Total bobot:</span>{' '}
                  <span className="font-semibold text-light-on-surface">
                    {preflightExam.totalWeight}
                  </span>
                </div>
                <div>
                  <span className="text-slate-muted">Durasi / KKM:</span>{' '}
                  <span className="font-semibold text-light-on-surface">
                    {preflightExam.durationMinutes}m / {preflightExam.passingGrade}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-muted">Batas strike:</span>{' '}
                  <span className="font-semibold text-light-on-surface">
                    {preflightExam.maxViolations}x
                  </span>
                </div>
              </div>

              <div className="text-[12px] text-slate-muted">
                Target kelas:{' '}
                <span className="font-mono text-light-on-surface">
                  {preflightExam.targetClassNames.join(', ') || 'Belum dipilih'}
                </span>
              </div>

              {preflightExam.questionsCount === 0 && (
                <div className="rounded border border-rose/30 bg-soft-rose p-3 text-[12px] text-on-soft-rose">
                  Paket ini belum memiliki soal. Tambahkan minimal 1 soal di Bank Soal terlebih dahulu.
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 border-t border-light-outline pt-4 sm:flex-row sm:items-center sm:justify-end">
              <button
                type="button"
                onClick={() => setPreflightExam(null)}
                className="h-10 w-full sm:w-auto rounded border border-light-outline px-4 text-[13px] font-medium"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  preflightExam.questionsCount === 0 ||
                  statusLoadingId === preflightExam.id
                }
                onClick={() => void handleQuickStatus(preflightExam.id, 'ongoing')}
                className="h-10 w-full sm:w-auto rounded bg-emerald px-4 text-[13px] font-medium text-white hover:opacity-95 disabled:opacity-50"
              >
                {statusLoadingId === preflightExam.id
                  ? 'Mengaktifkan...'
                  : 'Ya, Aktifkan Sesi Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Exam Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-md border border-light-outline bg-light-surface-card p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-light-outline pb-3">
              <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                {editingExamId ? 'Edit Pengaturan Paket Ujian' : 'Buat Paket Ujian Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded hover:bg-light-surface-variant"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleSaveExam} className="mt-4 flex flex-col gap-4">
              {error && (
                <div className="rounded border border-rose/30 bg-soft-rose p-3 text-[13px] text-on-soft-rose">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-[13px] font-medium text-light-on-surface">
                  Judul Paket Ujian
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Asesmen Kompetensi Matematika Semester Genap"
                  className="mt-1 h-10 w-full rounded border border-light-outline-strong px-3 text-[14px]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-light-on-surface">
                  Deskripsi / Instruksi Ruang Tunggu
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ringkasan cakupan materi ujian"
                  className="mt-1 w-full rounded border border-light-outline-strong p-3 text-[13px]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[13px] font-medium text-light-on-surface">
                    Periode Tahunan
                  </label>
                  <select
                    value={periodId}
                    disabled={Boolean(editingExamId)}
                    onChange={(e) => setPeriodId(Number(e.target.value))}
                    className="mt-1 h-10 w-full rounded border border-light-outline-strong bg-white px-3 text-[13px] disabled:bg-light-surface"
                  >
                    {periods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.year} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-light-on-surface">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="mt-1 h-10 w-full rounded border border-light-outline-strong px-3 text-[13px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[13px] font-medium text-light-on-surface">
                    Nilai KKM (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={passingGrade}
                    onChange={(e) => setPassingGrade(Number(e.target.value))}
                    className="mt-1 h-10 w-full rounded border border-light-outline-strong px-3 text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-light-on-surface">
                    Batas Strike
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={maxViolations}
                    onChange={(e) => setMaxViolations(Number(e.target.value))}
                    className="mt-1 h-10 w-full rounded border border-light-outline-strong px-3 text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-light-on-surface">
                    Aksi Strike
                  </label>
                  <select
                    value={violationAction}
                    onChange={(e) =>
                      setViolationAction(e.target.value as 'lock' | 'force_submit')
                    }
                    className="mt-1 h-10 w-full rounded border border-light-outline-strong bg-white px-2.5 text-[13px]"
                  >
                    <option value="lock">Kunci Sesi</option>
                    <option value="force_submit">Submit Paksa</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="text-[13px] font-medium text-light-on-surface">
                  Target Kelas Peserta
                </div>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {classes.map((c) => {
                    const active = selectedClassIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleClassId(c.id)}
                        className={cn(
                          'rounded border px-3 py-1.5 font-mono text-[12px] font-medium transition-colors duration-state-change',
                          active
                            ? 'border-royal-blue bg-soft-blue text-on-soft-blue'
                            : 'border-light-outline bg-light-surface text-slate-muted'
                        )}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2 text-[13px]">
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={randomizeQuestions}
                      onChange={(e) => setRandomizeQuestions(e.target.checked)}
                      className="accent-royal-blue"
                    />
                    <span>Acak urutan soal</span>
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={randomizeOptions}
                      onChange={(e) => setRandomizeOptions(e.target.checked)}
                      className="accent-royal-blue"
                    />
                    <span>Acak urutan opsi PG</span>
                  </label>
                </div>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showReviewAfterGraded}
                    onChange={(e) => setShowReviewAfterGraded(e.target.checked)}
                    className="accent-royal-blue"
                  />
                  <span>Tampilkan pembahasan soal &amp; catatan Essay di rapor mahasiswa</span>
                </label>
              </div>

              <div className="mt-2 flex flex-col-reverse gap-2 border-t border-light-outline pt-4 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-10 w-full sm:w-auto rounded border border-light-outline px-4 text-[13px] font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 w-full sm:w-auto rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover disabled:opacity-60"
                >
                  {saving
                    ? 'Menyimpan...'
                    : editingExamId
                    ? 'Simpan Perubahan'
                    : 'Simpan & Buka Bank Soal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
