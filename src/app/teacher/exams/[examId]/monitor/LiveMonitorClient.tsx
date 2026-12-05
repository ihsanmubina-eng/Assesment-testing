'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  History,
  Laptop,
  RefreshCw,
  Send,
  Smartphone,
  Unlock,
  X,
} from 'lucide-react';
import { cn, formatCountdown, formatDateTimeId } from '@/lib/utils';

const EXAM_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  published: 'Terpublikasi',
  ongoing: 'Berlangsung',
  closed: 'Ditutup',
  archived: 'Arsip',
};

const VIOLATION_TYPE_LABELS: Record<string, string> = {
  exit_fullscreen: 'Keluar layar penuh',
  tab_switch: 'Berpindah tab browser',
  window_blur: 'Fokus jendela berpindah',
  copy_paste: 'Percobaan salin/tempel',
  devtools: 'Membuka DevTools',
  right_click: 'Klik kanan di area soal',
};

interface ParticipantRow {
  attemptId: number;
  userId: number;
  identityNumber: string;
  name: string;
  className: string;
  status: string;
  answeredCount: number;
  totalQuestions: number;
  remainingSeconds: number;
  violationCount: number;
  effectiveMaxViolations: number;
  deviceInfo: {
    device_type?: string;
    os?: string;
    browser?: string;
  } | null;
  lastHeartbeatAt: string | null;
  unlockReason: string | null;
  unlockedByName: string | null;
  violations: Array<{
    id: number;
    violationType: string;
    strikeNumber: number;
    occurredAt: string;
  }>;
}

export function LiveMonitorClient({
  examId,
  allExams,
}: {
  examId: number;
  allExams: Array<{ id: number; title: string; status: string }>;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [examTitle, setExamTitle] = useState('');
  const [kpi, setKpi] = useState({
    inProgress: 0,
    locked: 0,
    submitted: 0,
    totalViolations: 0,
  });
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);

  const [selectedLogRow, setSelectedLogRow] = useState<ParticipantRow | null>(null);
  const [unlockTarget, setUnlockTarget] = useState<ParticipantRow | null>(null);
  const [unlockReason, setUnlockReason] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const fetchLive = useCallback(async () => {
    try {
      const res = await fetch(`/api/teacher/exams/${examId}/live-status`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json = await res.json();
      setExamTitle(json.exam.title);
      setKpi(json.kpi);
      setParticipants(json.participants);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    void fetchLive();
    // Polling tiap 10 detik sesuai PRD Bagian 1.4 Modul D
    const id = setInterval(() => {
      void fetchLive();
    }, 10_000);
    return () => clearInterval(id);
  }, [fetchLive]);

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!unlockTarget) return;
    setUnlockError(null);
    setUnlocking(true);

    try {
      const res = await fetch(
        `/api/teacher/attempts/${unlockTarget.attemptId}/unlock`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: unlockReason }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setUnlockError(json?.error || 'Gagal membuka kunci sesi');
        setUnlocking(false);
        return;
      }
      setUnlockTarget(null);
      setUnlockReason('');
      await fetchLive();
    } finally {
      setUnlocking(false);
    }
  }

  async function handleForceSubmit(row: ParticipantRow) {
    if (
      !confirm(
        `Kumpulkan paksa sesi pengerjaan milik ${row.name} (${row.identityNumber}) sekarang?`
      )
    ) {
      return;
    }
    await fetch(`/api/teacher/attempts/${row.attemptId}/force-submit`, {
      method: 'POST',
    });
    await fetchLive();
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Top Back Navigation, Exam Switcher & Auto-Poll Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-light-outline bg-light-surface-card p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/teacher/exams"
            className="inline-flex h-9 items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            <span>Daftar Paket</span>
          </Link>
          <Link
            href={`/teacher/exams/${examId}/questions`}
            className="inline-flex h-9 items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3 text-[13px] font-medium text-light-on-surface-variant hover:bg-light-surface-variant"
          >
            <BookOpen className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Bank Soal</span>
          </Link>
          <select
            aria-label="Pilih paket ujian"
            value={examId}
            onChange={(e) =>
              router.push(`/teacher/exams/${e.target.value}/monitor`)
            }
            className="h-9 rounded border border-light-outline-strong bg-white px-3 text-[13px] font-medium text-light-on-surface"
          >
            {allExams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({EXAM_STATUS_LABELS[ex.status] ?? ex.status})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-slate-muted">
            <span className="h-2 w-2 rounded-full bg-emerald" />
            Pembaruan otomatis tiap 10 detik
          </span>
          <button
            type="button"
            onClick={() => void fetchLive()}
            className="inline-flex h-9 items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3 text-[12px] font-medium text-light-on-surface hover:bg-light-surface-variant"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* 4 Live KPI Cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
          <div className="text-[13px] text-slate-muted">Sedang Mengerjakan</div>
          <div className="mt-2 font-headline text-[28px] font-semibold leading-none text-royal-blue tabular-nums">
            {kpi.inProgress}
          </div>
          <div className="mt-2 text-[12px] text-slate-muted">Peserta aktif saat ini</div>
        </div>

        <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
          <div className="text-[13px] text-slate-muted">Sesi Terkunci</div>
          <div
            className={cn(
              'mt-2 font-headline text-[28px] font-semibold leading-none tabular-nums',
              kpi.locked > 0 ? 'text-rose' : 'text-light-on-surface'
            )}
          >
            {kpi.locked}
          </div>
          <div className="mt-2 text-[12px] text-slate-muted">
            {kpi.locked > 0
              ? 'Menunggu verifikasi pengawas'
              : 'Tidak ada sesi terkunci'}
          </div>
        </div>

        <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
          <div className="text-[13px] text-slate-muted">Sudah Mengumpulkan</div>
          <div className="mt-2 font-headline text-[28px] font-semibold leading-none text-emerald tabular-nums">
            {kpi.submitted}
          </div>
          <div className="mt-2 text-[12px] text-slate-muted">
            Selesai mengerjakan ujian
          </div>
        </div>

        <div className="rounded-md border border-light-outline bg-light-surface-card p-5">
          <div className="text-[13px] text-slate-muted">
            Total Pelanggaran Tercatat
          </div>
          <div
            className={cn(
              'mt-2 font-headline text-[28px] font-semibold leading-none tabular-nums',
              kpi.totalViolations > 0 ? 'text-amber' : 'text-light-on-surface'
            )}
          >
            {kpi.totalViolations}
          </div>
          <div className="mt-2 text-[12px] text-slate-muted">
            Akumulasi strike seluruh peserta
          </div>
        </div>
      </section>

      {/* Live Participant Table */}
      <section className="overflow-hidden rounded-md border border-light-outline bg-light-surface-card">
        <div className="flex items-center justify-between border-b border-light-outline px-6 py-4">
          <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
            Peserta Sesi · {examTitle || 'Memuat...'}
          </h2>
          <span className="font-mono text-[12px] text-slate-muted tabular-nums">
            {participants.length} peserta
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-light-outline bg-light-surface text-[12px] font-medium text-slate-muted">
                <th className="px-6 py-3">Peserta</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3">Perangkat</th>
                <th className="px-4 py-3">Progres Soal</th>
                <th className="px-4 py-3 text-right">Sisa Waktu</th>
                <th className="px-4 py-3 text-center">Strike</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-6 py-3 text-right">Tindakan Pengawas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-slate-muted">
                    Memuat status sesi langsung...
                  </td>
                </tr>
              ) : participants.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-slate-muted">
                    Belum ada peserta yang memulai sesi ujian ini.
                  </td>
                </tr>
              ) : (
                participants.map((p) => {
                  const pct =
                    p.totalQuestions > 0
                      ? Math.round((p.answeredCount / p.totalQuestions) * 100)
                      : 0;
                  const isMobile = p.deviceInfo?.device_type === 'mobile';

                  return (
                    <tr
                      key={p.attemptId}
                      className={cn(
                        'transition-colors duration-state-change',
                        p.status === 'locked'
                          ? 'bg-soft-rose/30'
                          : 'hover:bg-light-surface/80'
                      )}
                    >
                      <td className="px-6 py-3.5">
                        <div className="font-medium text-light-on-surface">
                          {p.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-muted tabular-nums">
                          NIM {p.identityNumber}
                        </div>
                        {p.unlockReason && (
                          <div className="mt-1 text-[11px] text-emerald">
                            Dibuka ulang: {p.unlockReason}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-[12px] text-light-on-surface-variant">
                        {p.className}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="inline-flex items-center gap-1.5 text-[12px] text-light-on-surface-variant">
                          {isMobile ? (
                            <Smartphone
                              className="h-4 w-4 text-slate-muted"
                              strokeWidth={1.5}
                            />
                          ) : (
                            <Laptop
                              className="h-4 w-4 text-slate-muted"
                              strokeWidth={1.5}
                            />
                          )}
                          <span>
                            {p.deviceInfo?.os || 'Web'} ·{' '}
                            {p.deviceInfo?.browser || 'Browser'}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 min-w-[140px]">
                        <div className="flex items-center justify-between font-mono text-[12px] tabular-nums">
                          <span>
                            {p.answeredCount}/{p.totalQuestions}
                          </span>
                          <span className="text-slate-muted">{pct}%</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-light-surface-variant">
                          <div
                            className="h-full rounded-full bg-royal-blue"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono text-[13px] tabular-nums">
                        {p.status === 'in_progress' || p.status === 'locked'
                          ? formatCountdown(p.remainingSeconds)
                          : '—'}
                      </td>

                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 font-mono text-[12px] font-semibold tabular-nums',
                            p.violationCount >= p.effectiveMaxViolations
                              ? 'bg-soft-rose text-on-soft-rose'
                              : p.violationCount > 0
                              ? 'bg-soft-amber text-on-soft-amber'
                              : 'bg-light-surface-variant text-slate-muted'
                          )}
                        >
                          {p.violationCount}/{p.effectiveMaxViolations}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        {p.status === 'locked' ? (
                          <span className="rounded bg-soft-rose px-2 py-0.5 text-[11px] font-medium text-on-soft-rose">
                            Terkunci
                          </span>
                        ) : p.status === 'in_progress' ? (
                          <span className="inline-flex items-center gap-1.5 rounded bg-soft-blue px-2 py-0.5 text-[11px] font-medium text-on-soft-blue">
                            <span className="h-1.5 w-1.5 rounded-full bg-royal-blue" />
                            Mengerjakan
                          </span>
                        ) : p.status === 'waiting_grading' ? (
                          <span className="rounded bg-soft-amber px-2 py-0.5 text-[11px] font-medium text-on-soft-amber">
                            Menunggu Koreksi
                          </span>
                        ) : (
                          <span className="rounded bg-soft-emerald px-2 py-0.5 text-[11px] font-medium text-on-soft-emerald">
                            Selesai Dinilai
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedLogRow(p)}
                            className="inline-flex h-8 items-center gap-1 rounded border border-light-outline bg-white px-2.5 text-[12px] font-medium text-light-on-surface hover:bg-light-surface-variant"
                          >
                            <History className="h-3.5 w-3.5" strokeWidth={1.5} />
                            <span>Log ({p.violations.length})</span>
                          </button>

                          {p.status === 'locked' && (
                            <button
                              type="button"
                              onClick={() => {
                                setUnlockError(null);
                                setUnlockReason('');
                                setUnlockTarget(p);
                              }}
                              className="inline-flex h-8 items-center gap-1 rounded bg-royal-blue px-2.5 text-[12px] font-medium text-white hover:bg-royal-blue-hover"
                            >
                              <Unlock className="h-3.5 w-3.5" strokeWidth={1.5} />
                              <span>Unlock Sesi</span>
                            </button>
                          )}

                          {(p.status === 'in_progress' ||
                            p.status === 'locked') && (
                            <button
                              type="button"
                              onClick={() => void handleForceSubmit(p)}
                              title="Kumpulkan paksa sesi peserta"
                              className="inline-flex h-8 items-center gap-1 rounded border border-rose/30 bg-soft-rose px-2.5 text-[12px] font-medium text-on-soft-rose hover:bg-rose/15"
                            >
                              <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                              <span>Akhiri Sesi</span>
                            </button>
                          )}

                          {p.status === 'waiting_grading' && (
                            <Link
                              href={`/teacher/grading/${p.attemptId}`}
                              className="inline-flex h-8 items-center gap-1 rounded bg-royal-blue px-2.5 text-[12px] font-medium text-white hover:bg-royal-blue-hover"
                            >
                              <span>Koreksi Essay</span>
                            </Link>
                          )}

                          {p.status === 'graded' && (
                            <Link
                              href={`/teacher/students/${p.userId}/reports/${p.attemptId}?from=monitor`}
                              className="inline-flex h-8 items-center gap-1 rounded border border-light-outline bg-light-surface px-2.5 text-[12px] font-medium text-royal-blue hover:bg-soft-blue"
                            >
                              <span>Rapor</span>
                              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Detail Log Pelanggaran */}
      {selectedLogRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-md border border-light-outline bg-light-surface-card p-6">
            <div className="flex items-center justify-between border-b border-light-outline pb-3">
              <div>
                <h3 className="font-headline text-[16px] font-semibold text-light-on-surface">
                  Kronologi Log Pelanggaran
                </h3>
                <p className="text-[12px] text-slate-muted">
                  {selectedLogRow.name} · NIM {selectedLogRow.identityNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLogRow(null)}
                className="flex h-8 w-8 items-center justify-center rounded hover:bg-light-surface-variant"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            {selectedLogRow.violations.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-slate-muted">
                Tidak ada pelanggaran tercatat pada sesi peserta ini.
              </p>
            ) : (
              <ul className="mt-4 max-h-72 divide-y divide-light-outline overflow-y-auto text-[13px]">
                {selectedLogRow.violations.map((v) => (
                  <li key={v.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="rounded bg-soft-rose px-2 py-0.5 font-mono text-[11px] font-semibold text-on-soft-rose">
                        Strike #{v.strikeNumber}
                      </span>
                      <span className="ml-2 font-medium text-light-on-surface">
                        {VIOLATION_TYPE_LABELS[v.violationType] ?? v.violationType}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-muted tabular-nums">
                      {formatDateTimeId(v.occurredAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Modal Unlock Sesi (Alasan Pembukaan Kunci Wajib) */}
      {unlockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-md border border-light-outline bg-light-surface-card p-6">
            <div className="flex items-center justify-between border-b border-light-outline pb-3">
              <h3 className="font-headline text-[17px] font-semibold text-light-on-surface">
                Buka Kunci Sesi Peserta
              </h3>
              <button
                type="button"
                onClick={() => setUnlockTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded hover:bg-light-surface-variant"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleUnlockSubmit} className="mt-4 flex flex-col gap-4">
              <p className="text-[13px] leading-relaxed text-slate-muted">
                Anda akan mengaktifkan kembali sesi{' '}
                <span className="font-medium text-light-on-surface">
                  {unlockTarget.name}
                </span>{' '}
                dan memberikan kelonggaran batas pelanggaran +1 strike. Tindakan ini
                dicatat di Audit Log sistem.
              </p>

              {unlockError && (
                <div className="rounded border border-rose/30 bg-soft-rose p-2.5 text-[12px] text-on-soft-rose">
                  {unlockError}
                </div>
              )}

              <div>
                <label className="block text-[13px] font-medium text-light-on-surface">
                  Alasan Pembukaan Kunci (Wajib)
                </label>
                <textarea
                  rows={3}
                  required
                  value={unlockReason}
                  onChange={(e) => setUnlockReason(e.target.value)}
                  placeholder="Contoh: Notifikasi sistem operasi muncul tidak sengaja, telah diverifikasi pengawas ruang."
                  className="mt-1.5 w-full rounded border border-light-outline-strong p-3 text-[13px]"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUnlockTarget(null)}
                  className="h-10 rounded border border-light-outline px-4 text-[13px] font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={unlocking}
                  className="inline-flex h-10 items-center gap-1.5 rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover disabled:opacity-60"
                >
                  <Unlock className="h-4 w-4" strokeWidth={1.5} />
                  <span>{unlocking ? 'Membuka...' : 'Konfirmasi Unlock'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
