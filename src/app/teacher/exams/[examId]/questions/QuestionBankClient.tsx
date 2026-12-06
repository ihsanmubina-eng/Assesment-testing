'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Radio,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { uploadFormulaImage, validateImageMeta } from '@/lib/storage-client';
import { cn, formatDateTimeId } from '@/lib/utils';

interface QuestionBankProps {
  exam: {
    id: number;
    title: string;
    status: string;
    durationMinutes: number;
    passingGrade: number;
    targetClassNames: string[];
  };
  topics: Array<{ id: number; code: string; name: string }>;
  questions: Array<{
    id: number;
    orderNumber: number;
    type: 'pg' | 'essay';
    topicCode: string;
    topicName: string;
    weight: number;
    questionText: string;
    imagePath: string | null;
    correctOptionLabel: string | null;
    essayRubric: string | null;
    gradedCount?: number;
    avgPct?: number | null;
    options: Array<{ label: string; optionText: string }>;
  }>;
  batches: Array<{
    id: number;
    excelFilename: string;
    zipFilename: string | null;
    totalRows: number;
    successRows: number;
    failedRows: number;
    createdAt: string;
  }>;
}

export function QuestionBankClient({
  exam,
  topics,
  questions,
  batches,
}: QuestionBankProps) {
  const router = useRouter();
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<string>('');
  const [importResult, setImportResult] = useState<{
    successRows: number;
    failedRows: number;
    errorLog: Array<{ row: number; column: string; message: string }>;
  } | null>(null);

  const totalWeight = questions.reduce((acc, q) => acc + q.weight, 0);
  const STATUS_LABELS: Record<string, string> = {
    draft: 'Draft',
    published: 'Terpublikasi',
    ongoing: 'Berlangsung',
    closed: 'Ditutup',
    archived: 'Arsip',
  };

  async function handleStatusChange(nextStatus: string) {
    setStatusUpdating(true);
    const res = await fetch(`/api/teacher/exams/${exam.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    setStatusUpdating(false);
    if (!res.ok) {
      alert(json?.error || 'Gagal memperbarui status ujian');
      return;
    }
    router.refresh();
  }

  async function handleDeleteQuestion(qId: number) {
    if (!confirm('Hapus soal ini dari bank soal?')) return;
    await fetch(`/api/teacher/questions/${qId}`, { method: 'DELETE' });
    router.refresh();
  }

  function handleDownloadTemplate() {
    const sampleTopic = topics[0]?.code || 'ALJ';
    const sampleTopic2 = topics[1]?.code || 'KLK';
    const templateRows = [
      {
        no: 1,
        tipe_soal: 'pg',
        kategori_topik: sampleTopic,
        bobot_nilai: 10,
        gambar: '',
        soal: 'Jika determinan matriks 2x2 [[a, 2], [3, 4]] bernilai 10, maka nilai a adalah...',
        opsi_a: '2',
        opsi_b: '3',
        opsi_c: '4',
        opsi_d: '5',
        opsi_e: '6',
        kunci_jawaban: 'C',
      },
      {
        no: 2,
        tipe_soal: 'essay',
        kategori_topik: sampleTopic2,
        bobot_nilai: 20,
        gambar: '',
        soal: 'Tentukan turunan pertama dari f(x) = (3x^2 + 1)^4 menggunakan aturan rantai.',
        opsi_a: '',
        opsi_b: '',
        opsi_c: '',
        opsi_d: '',
        opsi_e: '',
        kunci_jawaban: "Misalkan u = 3x^2 + 1 maka f'(x) = 4(3x^2 + 1)^3 * 6x = 24x(3x^2 + 1)^3.",
      },
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(templateRows);
    XLSX.utils.book_append_sheet(wb, ws, 'Template_Bank_Soal');

    const topicRef = topics.map((t) => ({
      kode_topik: t.code,
      nama_topik: t.name,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(topicRef),
      'Daftar_Kode_Topik'
    );

    XLSX.writeFile(wb, 'Template_Import_Soal_AsesmenMTK.xlsx');
  }

  /**
   * Client-Side Excel + ZIP Extraction & Direct Image Upload
   * Menghindari error 413 Payload Too Large (limit 4.5 MB Vercel Serverless).
   */
  async function handleRunImport(e: React.FormEvent) {
    e.preventDefault();
    if (!excelFile) return;

    setImporting(true);
    setImportResult(null);
    setImportProgress('Membaca lembar kerja Excel di browser...');

    try {
      const preErrors: Array<{ row: number; column: string; message: string }> = [];
      const zipEntriesByLowerName = new Map<
        string,
        { name: string; entry: JSZip.JSZipObject }
      >();

      if (zipFile) {
        setImportProgress('Memvalidasi & mengekstrak arsip gambar ZIP...');
        const zip = await JSZip.loadAsync(await zipFile.arrayBuffer());

        for (const [relativePath, zipEntry] of Object.entries(zip.files)) {
          if (zipEntry.dir) continue;
          if (relativePath.includes('..') || relativePath.startsWith('/')) {
            preErrors.push({
              row: 0,
              column: 'zip',
              message: `Entri ZIP ditolak demi keamanan path: ${relativePath}`,
            });
            continue;
          }
          const baseName = relativePath.split('/').pop() || relativePath;
          if (baseName.startsWith('.')) continue;

          const ext = baseName.split('.').pop()?.toLowerCase() ?? '';
          if (!['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext)) {
            preErrors.push({
              row: 0,
              column: 'zip',
              message: `File berbahaya/tidak didukung di dalam ZIP ditolak: ${baseName}`,
            });
            continue;
          }
          zipEntriesByLowerName.set(baseName.toLowerCase(), {
            name: baseName,
            entry: zipEntry,
          });
        }
      }

      const wb = XLSX.read(await excelFile.arrayBuffer(), { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
        defval: '',
      });

      const processedRows = [];
      for (let i = 0; i < rawRows.length; i += 1) {
        const r = rawRows[i];
        const rowNumber = i + 2; // Baris 1 adalah header
        const gambarName = String(r.gambar ?? '').trim();

        let imageUrl: string | null = null;
        let imageError: string | null = null;

        if (gambarName) {
          const found = zipEntriesByLowerName.get(gambarName.toLowerCase());
          if (!found) {
            imageError = `File ${gambarName} tidak ditemukan di dalam arsip ZIP.`;
          } else {
            setImportProgress(
              `Mengunggah gambar ${found.name} (baris ${rowNumber})...`
            );
            const blob = await found.entry.async('blob');
            const metaErr = validateImageMeta(found.name, blob.size);
            if (metaErr) {
              imageError = metaErr;
            } else {
              try {
                imageUrl = await uploadFormulaImage(blob, found.name, exam.id);
              } catch (uploadErr) {
                imageError =
                  uploadErr instanceof Error
                    ? uploadErr.message
                    : `Gagal unggah ${found.name}`;
              }
            }
          }
        }

        processedRows.push({
          rowNumber,
          no: Number(r.no || i + 1),
          tipe_soal: String(r.tipe_soal ?? ''),
          kategori_topik: String(r.kategori_topik ?? ''),
          bobot_nilai: Number(r.bobot_nilai ?? 0),
          gambar: gambarName || null,
          imageUrl,
          imageError,
          soal: String(r.soal ?? ''),
          opsi_a: String(r.opsi_a ?? ''),
          opsi_b: String(r.opsi_b ?? ''),
          opsi_c: String(r.opsi_c ?? ''),
          opsi_d: String(r.opsi_d ?? ''),
          opsi_e: String(r.opsi_e ?? ''),
          kunci_jawaban: String(r.kunci_jawaban ?? ''),
        });
      }

      setImportProgress('Menyimpan bank soal tervalidasi ke database...');
      const res = await fetch(`/api/teacher/exams/${exam.id}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          excelFilename: excelFile.name,
          zipFilename: zipFile?.name ?? null,
          rows: processedRows,
          preErrors,
        }),
      });

      const json = await res.json();
      setImportResult({
        successRows: json.successRows ?? 0,
        failedRows: json.failedRows ?? 0,
        errorLog: json.errorLog ?? [],
      });
      setImportProgress('');
      router.refresh();
    } catch (err) {
      setImportProgress('');
      setImportResult({
        successRows: 0,
        failedRows: 1,
        errorLog: [
          {
            row: 0,
            column: 'file',
            message:
              err instanceof Error
                ? err.message
                : 'Gagal membaca file Excel atau ZIP',
          },
        ],
      });
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/teacher/exams"
            className="inline-flex h-9 items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            <span>Daftar Paket</span>
          </Link>

          <div className="text-[13px] text-slate-muted tabular-nums">
            <span className="font-semibold text-light-on-surface">
              {questions.length} Soal
            </span>{' '}
            · Total Bobot{' '}
            <span className="font-mono font-semibold text-light-on-surface">
              {totalWeight}
            </span>{' '}
            · Status:{' '}
            <span className="font-medium text-royal-blue">
              {STATUS_LABELS[exam.status] ?? exam.status}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(exam.status === 'draft' ||
            exam.status === 'published' ||
            exam.status === 'closed') && (
            <button
              type="button"
              disabled={statusUpdating}
              onClick={() => handleStatusChange('ongoing')}
              className="inline-flex h-10 items-center rounded bg-emerald px-3.5 text-[13px] font-medium text-white hover:opacity-95 disabled:opacity-50"
            >
              {exam.status === 'closed'
                ? 'Buka Kembali Sesi'
                : 'Publikasikan & Aktifkan Sesi'}
            </button>
          )}
          {exam.status === 'ongoing' && (
            <button
              type="button"
              disabled={statusUpdating}
              onClick={() => handleStatusChange('closed')}
              className="inline-flex h-10 items-center rounded border border-amber/40 bg-soft-amber px-3.5 text-[13px] font-medium text-on-soft-amber hover:bg-amber/15"
            >
              Tutup Sesi Ujian
            </button>
          )}

          <Link
            href={`/teacher/exams/${exam.id}/monitor`}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3.5 py-1.5 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant"
          >
            <Radio className="h-4 w-4 text-royal-blue" strokeWidth={1.5} />
            <span>Monitor Live</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setImportResult(null);
              setImportModalOpen(true);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded border border-light-outline bg-light-surface-card px-3.5 py-1.5 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald" strokeWidth={1.5} />
            <span>Import Excel + ZIP</span>
          </button>

          <Link
            href={`/teacher/exams/${exam.id}/questions/create`}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded bg-royal-blue px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-royal-blue-hover"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            <span>Tambah Soal Manual</span>
          </Link>
        </div>
      </div>

      {/* Question List */}
      {questions.length === 0 ? (
        <div className="rounded-md border border-light-outline bg-light-surface-card p-10 text-center">
          <p className="text-[15px] font-medium text-light-on-surface">
            Bank soal masih kosong
          </p>
          <p className="mt-1 text-[13px] text-slate-muted">
            Tambahkan soal secara manual dengan Live Preview atau unggah massal via
            template Excel + ZIP gambar rumus.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {questions.map((q, idx) => (
            <div
              key={q.id}
              className="rounded-md border border-light-outline bg-light-surface-card p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-light-surface-variant px-2.5 py-0.5 font-mono text-[12px] font-semibold text-light-on-surface tabular-nums">
                    No. {idx + 1}
                  </span>
                  <span
                    className={cn(
                      'rounded px-2.5 py-0.5 text-[12px] font-medium',
                      q.type === 'pg'
                        ? 'bg-soft-blue text-on-soft-blue'
                        : 'bg-soft-amber text-on-soft-amber'
                    )}
                  >
                    {q.type === 'pg' ? 'Pilihan Ganda' : 'Essay Uraian'}
                  </span>
                  <span className="rounded border border-light-outline bg-light-surface px-2.5 py-0.5 text-[12px] text-light-on-surface-variant">
                    {q.topicCode} · {q.topicName}
                  </span>
                  <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                    Bobot {q.weight}
                  </span>
                  {q.avgPct !== null && q.avgPct !== undefined && (q.gradedCount ?? 0) > 0 && (
                    <span
                      title={`Rata-rata capaian dari ${q.gradedCount} peserta dinilai`}
                      className={cn(
                        'rounded px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums',
                        q.avgPct < 50
                          ? 'bg-soft-rose text-on-soft-rose'
                          : q.avgPct >= 75
                          ? 'bg-soft-emerald text-on-soft-emerald'
                          : 'bg-light-surface-variant text-light-on-surface-variant'
                      )}
                    >
                      {q.type === 'pg' ? 'Benar' : 'Rata-rata'} {q.avgPct}% ({q.gradedCount} mhs)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/teacher/questions/${q.id}/edit`}
                    className="inline-flex h-8 items-center gap-1 rounded border border-light-outline bg-light-surface px-2.5 text-[12px] font-medium text-light-on-surface hover:bg-light-surface-variant"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Edit</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDeleteQuestion(q.id)}
                    className="inline-flex h-8 items-center gap-1 rounded border border-light-outline bg-light-surface px-2.5 text-[12px] font-medium text-rose hover:bg-soft-rose"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-3">
                {q.imagePath && (
                  <div className="max-w-md rounded border border-light-outline bg-light-surface p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={q.imagePath}
                      alt={`Gambar soal ${idx + 1}`}
                      className="max-h-36 object-contain"
                    />
                  </div>
                )}

                <p className="text-[14px] leading-relaxed text-light-on-surface">
                  {q.questionText}
                </p>

                {q.type === 'pg' ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const isKey = opt.label === q.correctOptionLabel;
                      return (
                        <div
                          key={opt.label}
                          className={cn(
                            'flex items-start gap-2 rounded border px-3 py-2 text-[13px]',
                            isKey
                              ? 'border-emerald/40 bg-soft-emerald/60 font-medium text-on-soft-emerald'
                              : 'border-light-outline bg-light-surface text-light-on-surface-variant'
                          )}
                        >
                          <span className="font-mono font-semibold">{opt.label}.</span>
                          <span>{opt.optionText}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  q.essayRubric && (
                    <div className="rounded border border-light-outline bg-light-surface p-3 text-[12px] text-light-on-surface-variant">
                      <span className="font-semibold text-light-on-surface">
                        Rubrik Kunci Dosen:{' '}
                      </span>
                      {q.essayRubric}
                    </div>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Recent Import Batches */}
      {batches.length > 0 && (
        <section className="rounded-md border border-light-outline bg-light-surface-card p-5">
          <h3 className="font-headline text-[15px] font-semibold text-light-on-surface">
            Riwayat Batch Import Terakhir
          </h3>
          <div className="mt-3 divide-y divide-light-outline text-[13px]">
            {batches.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <span className="font-medium text-light-on-surface">
                    {b.excelFilename}
                  </span>
                  {b.zipFilename && (
                    <span className="ml-2 font-mono text-[12px] text-slate-muted">
                      + {b.zipFilename}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 font-mono text-[12px] tabular-nums">
                  <span className="text-emerald">{b.successRows} sukses</span>
                  <span className={b.failedRows > 0 ? 'text-rose' : 'text-slate-muted'}>
                    {b.failedRows} gagal
                  </span>
                  <span className="text-slate-muted">
                    {formatDateTimeId(b.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Modal Import Excel + ZIP (Client-Side Extraction) */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-md border border-light-outline bg-light-surface-card p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-light-outline pb-3">
              <div className="min-w-0">
                <h2 className="font-headline text-[17px] sm:text-[18px] font-semibold text-light-on-surface">
                  Import Bank Soal Massal (Excel + ZIP)
                </h2>
                <p className="text-[12px] text-slate-muted">
                  Diekstrak langsung di browser untuk melewati batas 4,5 MB serverless
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded hover:bg-light-surface-variant"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded border border-light-outline bg-light-surface p-3.5 sm:p-4">
              <div className="text-[13px] text-light-on-surface-variant break-words">
                Unduh template resmi berformat kolom baku (<code className="font-mono">no, tipe_soal, kategori_topik, bobot_nilai, gambar, soal, opsi_a..e, kunci_jawaban</code>).
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded border border-light-outline bg-white px-3 py-2 text-[12px] font-medium text-royal-blue hover:bg-soft-blue"
              >
                <Download className="h-4 w-4" strokeWidth={1.5} />
                <span>Unduh Template .xlsx</span>
              </button>
            </div>

            <form onSubmit={handleRunImport} className="mt-4 flex flex-col gap-4">
              <div>
                <label className="block text-[13px] font-medium text-light-on-surface">
                  1. File Spreadsheet Soal (.xlsx) — Wajib
                </label>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  required
                  onChange={(e) => setExcelFile(e.target.files?.[0] ?? null)}
                  className="mt-1.5 block w-full rounded border border-light-outline-strong bg-white p-2 text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-light-on-surface">
                  2. Arsip Gambar Rumus (.zip) — Opsional (Wajib jika kolom gambar diisi)
                </label>
                <input
                  type="file"
                  accept=".zip"
                  onChange={(e) => setZipFile(e.target.files?.[0] ?? null)}
                  className="mt-1.5 block w-full rounded border border-light-outline-strong bg-white p-2 text-[13px]"
                />
              </div>

              {importProgress && (
                <div className="rounded border border-royal-blue/30 bg-soft-blue px-3.5 py-2.5 text-[13px] text-on-soft-blue">
                  {importProgress}
                </div>
              )}

              {importResult && (
                <div className="rounded border border-light-outline bg-light-surface p-4 text-[13px]">
                  <div className="flex items-center gap-4 font-medium tabular-nums">
                    <span className="text-emerald">
                      Berhasil diimpor: {importResult.successRows} soal
                    </span>
                    <span
                      className={
                        importResult.failedRows > 0 ? 'text-rose' : 'text-slate-muted'
                      }
                    >
                      Baris gagal: {importResult.failedRows}
                    </span>
                  </div>
                  {importResult.errorLog.length > 0 && (
                    <ul className="mt-2.5 max-h-40 overflow-y-auto divide-y divide-light-outline text-[12px] text-on-soft-rose">
                      {importResult.errorLog.map((err, i) => (
                        <li key={i} className="py-1.5">
                          <span className="font-mono font-semibold">
                            Baris {err.row} [{err.column}]:
                          </span>{' '}
                          {err.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="mt-2 flex items-center justify-end gap-2 border-t border-light-outline pt-4">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="h-10 rounded border border-light-outline px-4 text-[13px] font-medium"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={!excelFile || importing}
                  className="inline-flex h-10 items-center gap-2 rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" strokeWidth={1.5} />
                  <span>{importing ? 'Memproses...' : 'Mulai Import Soal'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
