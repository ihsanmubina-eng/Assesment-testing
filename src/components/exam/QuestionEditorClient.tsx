'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ImagePlus,
  Monitor,
  Save,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { FormulaImage } from '@/components/exam/FormulaImage';
import { uploadFormulaImage } from '@/lib/storage-client';
import { cn } from '@/lib/utils';

interface QuestionEditorProps {
  mode: 'create' | 'edit';
  examId: number;
  examTitle: string;
  questionId?: number;
  topics: Array<{ id: number; code: string; name: string }>;
  initialValues?: {
    type: 'pg' | 'essay';
    topicId: number;
    weight: number;
    questionText: string;
    imagePath: string | null;
    correctOptionLabel: string;
    essayRubric: string;
    options: Record<string, string>;
  };
}

const BUILTIN_FORMULA_SAMPLES = [
  { label: 'Integral Kurva', url: '/formulas/kalkulus-integral.svg' },
  { label: 'Matriks 3x3', url: '/formulas/aljabar-matriks.svg' },
  { label: 'Distribusi Normal', url: '/formulas/statistika-normal.svg' },
  { label: 'Proyeksi Vektor', url: '/formulas/geometri-vektor.svg' },
  { label: 'Graf Berbobot', url: '/formulas/diskrit-graf.svg' },
];

export function QuestionEditorClient({
  mode,
  examId,
  examTitle,
  questionId,
  topics,
  initialValues,
}: QuestionEditorProps) {
  const router = useRouter();
  const [type, setType] = useState<'pg' | 'essay'>(initialValues?.type ?? 'pg');
  const [topicId, setTopicId] = useState<number>(
    initialValues?.topicId ?? topics[0]?.id ?? 0
  );
  const [weight, setWeight] = useState<number>(initialValues?.weight ?? 10);
  const [imagePath, setImagePath] = useState<string | null>(
    initialValues?.imagePath ?? null
  );
  const [questionText, setQuestionText] = useState<string>(
    initialValues?.questionText ?? ''
  );
  const [options, setOptions] = useState<Record<string, string>>(
    initialValues?.options ?? {
      A: '',
      B: '',
      C: '',
      D: '',
      E: '',
    }
  );
  const [correctOptionLabel, setCorrectOptionLabel] = useState<string>(
    initialValues?.correctOptionLabel ?? 'A'
  );
  const [essayRubric, setEssayRubric] = useState<string>(
    initialValues?.essayRubric ?? ''
  );

  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasUnsavedChanges =
    !saving &&
    (questionText !== (initialValues?.questionText ?? '') ||
      essayRubric !== (initialValues?.essayRubric ?? '') ||
      imagePath !== (initialValues?.imagePath ?? null));

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  const selectedTopicName =
    topics.find((t) => t.id === topicId)?.name ?? 'Topik Matematika';

  async function handleFileDropOrSelect(file: File | undefined) {
    if (!file) return;
    setError(null);
    setUploadingImage(true);
    try {
      const url = await uploadFormulaImage(file, file.name, examId);
      setImagePath(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah gambar');
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const payload = {
      type,
      topicId,
      weight,
      imagePath,
      questionText,
      correctOptionLabel,
      essayRubric,
      options: ['A', 'B', 'C', 'D', 'E'].map((lbl) => ({
        label: lbl,
        optionText: options[lbl] ?? '',
      })),
    };

    const endpoint =
      mode === 'create'
        ? `/api/teacher/exams/${examId}/questions`
        : `/api/teacher/questions/${questionId}`;

    try {
      const res = await fetch(endpoint, {
        method: mode === 'create' ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || 'Gagal menyimpan soal');
        setSaving(false);
        return;
      }
      router.push(`/teacher/exams/${examId}/questions`);
      router.refresh();
    } catch {
      setError('Gagal terhubung ke server');
      setSaving(false);
    }
  }

  const activePreviewOptions = ['A', 'B', 'C', 'D', 'E']
    .map((lbl) => ({ label: lbl, text: options[lbl]?.trim() || '' }))
    .filter((o, idx) => o.text.length > 0 || idx < 4);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href={`/teacher/exams/${examId}/questions`}
          className="inline-flex max-w-full h-9 items-center gap-1.5 rounded border border-light-outline bg-light-surface-card px-3 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span className="truncate">Kembali ke Bank Soal ({examTitle})</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Form Editor */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-6 flex flex-col gap-5"
        >
          <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
            {mode === 'create' ? 'Input Soal Baru' : 'Edit Soal Ujian'}
          </h2>

          {error && (
            <div className="rounded border border-rose/30 bg-soft-rose p-3 text-[13px] text-on-soft-rose">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-[13px] font-medium text-light-on-surface">
                Tipe Soal
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'pg' | 'essay')}
                className="mt-1 h-10 w-full rounded border border-light-outline-strong bg-white px-3 text-[13px]"
              >
                <option value="pg">Pilihan Ganda (A–E)</option>
                <option value="essay">Essay Uraian</option>
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-light-on-surface">
                Kategori Topik MTK
              </label>
              <select
                value={topicId}
                onChange={(e) => setTopicId(Number(e.target.value))}
                className="mt-1 h-10 w-full rounded border border-light-outline-strong bg-white px-3 text-[13px]"
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} — {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-light-on-surface">
                Bobot Nilai
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                required
                value={weight}
                onChange={(e) => setWeight(Number(e.target.value))}
                className="mt-1 h-10 w-full rounded border border-light-outline-strong px-3 text-[13px]"
              />
            </div>
          </div>

          {/* Formula Image Drag & Drop */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-[13px] font-medium text-light-on-surface">
                Gambar Rumus / Grafik Matematika (Opsional, Maks 2 MB)
              </label>
              {imagePath && (
                <button
                  type="button"
                  onClick={() => setImagePath(null)}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-rose hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Hapus Gambar</span>
                </button>
              )}
            </div>

            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFileDropOrSelect(e.dataTransfer.files?.[0]);
              }}
              className="mt-1.5 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded border border-dashed border-light-outline-strong bg-light-surface p-5 text-center hover:border-royal-blue"
            >
              <ImagePlus className="h-5 w-5 text-royal-blue" strokeWidth={1.5} />
              <span className="text-[13px] font-medium text-light-on-surface">
                {uploadingImage
                  ? 'Mengunggah gambar rumus...'
                  : 'Seret gambar rumus ke sini atau klik untuk memilih file'}
              </span>
              <span className="text-[11px] text-slate-muted">
                Format .png, .jpg, .jpeg, .webp · Otomatis tampil di paling atas kartu soal
              </span>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.svg"
                className="hidden"
                onChange={(e) => void handleFileDropOrSelect(e.target.files?.[0])}
              />
            </label>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-muted">Contoh cepat:</span>
              {BUILTIN_FORMULA_SAMPLES.map((sample) => (
                <button
                  key={sample.url}
                  type="button"
                  onClick={() => setImagePath(sample.url)}
                  className={cn(
                    'rounded border px-2 py-0.5 text-[11px] transition-colors duration-state-change',
                    imagePath === sample.url
                      ? 'border-royal-blue bg-soft-blue text-on-soft-blue font-medium'
                      : 'border-light-outline bg-white text-slate-muted hover:text-light-on-surface'
                  )}
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          {/* Question Narrative */}
          <div>
            <label className="block text-[13px] font-medium text-light-on-surface">
              Narasi Pertanyaan
            </label>
            <textarea
              rows={4}
              required
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Tuliskan teks pertanyaan secara jelas..."
              className="mt-1.5 w-full rounded border border-light-outline-strong p-3 text-[14px] leading-relaxed"
            />
          </div>

          {type === 'pg' ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[13px] font-medium text-light-on-surface">
                  Pilihan Jawaban &amp; Kunci Benar (A–D wajib, E opsional)
                </span>
                <span className="font-mono text-[12px] text-emerald font-medium">
                  Kunci aktif: Opsi {correctOptionLabel}
                </span>
              </div>

              {(['A', 'B', 'C', 'D', 'E'] as const).map((lbl) => (
                <div key={lbl} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCorrectOptionLabel(lbl)}
                    title={`Jadikan ${lbl} sebagai kunci jawaban`}
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded border font-mono text-[13px] font-semibold transition-colors duration-state-change',
                      correctOptionLabel === lbl
                        ? 'border-emerald bg-emerald text-white'
                        : 'border-light-outline-strong bg-light-surface text-light-on-surface-variant'
                    )}
                  >
                    {lbl}
                  </button>
                  <input
                    type="text"
                    required={lbl !== 'E'}
                    value={options[lbl] ?? ''}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, [lbl]: e.target.value }))
                    }
                    placeholder={
                      lbl === 'E'
                        ? 'Teks opsi E (opsional)'
                        : `Teks pilihan jawaban ${lbl}`
                    }
                    className="h-10 flex-1 rounded border border-light-outline-strong px-3 text-[13px]"
                  />
                </div>
              ))}
            </div>
          ) : (
            <div>
              <label className="block text-[13px] font-medium text-light-on-surface">
                Rubrik Panduan Koreksi Dosen (Referensi di Ruang Koreksi Essay)
              </label>
              <textarea
                rows={4}
                value={essayRubric}
                onChange={(e) => setEssayRubric(e.target.value)}
                placeholder="Tuliskan tahapan poin penilaian untuk memudahkan koreksi..."
                className="mt-1.5 w-full rounded border border-light-outline-strong p-3 text-[13px] leading-relaxed"
              />
            </div>
          )}

          <div className="mt-2 flex items-center justify-end gap-2 border-t border-light-outline pt-4">
            <Link
              href={`/teacher/exams/${examId}/questions`}
              className="inline-flex h-10 items-center rounded border border-light-outline px-4 text-[13px] font-medium text-light-on-surface"
            >
              Batal
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded bg-royal-blue px-5 text-[13px] font-medium text-white hover:bg-royal-blue-hover disabled:opacity-60"
            >
              <Save className="h-4 w-4" strokeWidth={1.5} />
              <span>{saving ? 'Menyimpan...' : 'Simpan Soal'}</span>
            </button>
          </div>
        </form>

        {/* Right Column: Live Preview (Mobile 375px vs Desktop Frame) */}
        <div className="xl:col-span-5">
          <div className="sticky top-24 rounded-md border border-light-outline bg-light-surface-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline pb-3">
              <div>
                <h3 className="font-headline text-[15px] font-semibold text-light-on-surface">
                  Live Preview Peserta
                </h3>
                <p className="text-[12px] text-slate-muted">
                  Simulasi tampilan kartu soal di ruang CBT
                </p>
              </div>

              <div className="inline-flex rounded border border-light-outline bg-light-surface p-1">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded px-2.5 py-1 text-[12px] font-medium',
                    previewDevice === 'mobile'
                      ? 'bg-white text-royal-blue shadow-sm'
                      : 'text-slate-muted'
                  )}
                >
                  <Smartphone className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>HP</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded px-2.5 py-1 text-[12px] font-medium',
                    previewDevice === 'desktop'
                      ? 'bg-white text-royal-blue shadow-sm'
                      : 'text-slate-muted'
                  )}
                >
                  <Monitor className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Desktop</span>
                </button>
              </div>
            </div>

            <div className="mt-4 rounded bg-light-surface p-3 sm:p-4">
              <div
                className={cn(
                  'mx-auto rounded-md border border-light-outline bg-white p-4 flex flex-col gap-3.5 transition-colors',
                  previewDevice === 'mobile' ? 'max-w-[360px]' : 'w-full'
                )}
              >
                <div className="flex items-center justify-between border-b border-light-outline pb-2.5 text-[11px]">
                  <span className="rounded bg-soft-blue px-2 py-0.5 font-medium text-on-soft-blue">
                    {selectedTopicName}
                  </span>
                  <span className="font-mono text-slate-muted tabular-nums">
                    Bobot {weight} poin
                  </span>
                </div>

                {/* Aturan Mutlak: Gambar rumus tampil paling atas sebelum narasi */}
                {imagePath && <FormulaImage src={imagePath} compact={true} />}

                <div className="whitespace-pre-line text-[14px] leading-relaxed text-light-on-surface">
                  {questionText.trim() ||
                    'Pratinjau teks pertanyaan akan muncul di sini saat Anda mengetik...'}
                </div>

                {type === 'pg' ? (
                  <div className="flex flex-col gap-2">
                    {activePreviewOptions.map((opt) => (
                      <div
                        key={opt.label}
                        className={cn(
                          'flex items-start gap-2.5 rounded border p-2.5 text-[13px]',
                          opt.label === correctOptionLabel
                            ? 'border-royal-blue bg-soft-blue/50'
                            : 'border-light-outline bg-white'
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-semibold',
                            opt.label === correctOptionLabel
                              ? 'bg-royal-blue text-white'
                              : 'border border-light-outline-strong bg-light-surface text-slate-muted'
                          )}
                        >
                          {opt.label}
                        </span>
                        <span className="text-light-on-surface">
                          {opt.text || `Pilihan ${opt.label}`}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded border border-light-outline-strong bg-light-surface p-3 text-[12px] text-slate-muted">
                    Kolom jawaban uraian Essay peserta...
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
