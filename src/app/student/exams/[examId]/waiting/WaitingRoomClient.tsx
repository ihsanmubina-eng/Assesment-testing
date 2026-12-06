'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ArrowLeft,
  BatteryCharging,
  Cloud,
  Play,
  Shield,
} from 'lucide-react';

interface WaitingRoomProps {
  exam: {
    id: number;
    title: string;
    description: string | null;
    durationMinutes: number;
    passingGrade: number;
    maxViolations: number;
    violationAction: string;
    totalQuestions: number;
    pgCount: number;
    essayCount: number;
  };
  student: {
    name: string;
    identityNumber: string;
    className: string;
  };
}

function collectClientDeviceInfo() {
  if (typeof window === 'undefined') return {};
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isAndroid = /Android/.test(ua);
  const isMobile = isIOS || isAndroid || window.innerWidth < 768;
  const supportsFullscreen = Boolean(document.documentElement?.requestFullscreen);

  let os = 'Desktop OS';
  if (isIOS) os = 'iOS';
  else if (isAndroid) os = 'Android';
  else if (/Win/.test(ua)) os = 'Windows';
  else if (/Mac/.test(ua)) os = 'macOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg/.test(ua)) browser = 'Edge';
  else if (/Chrome/.test(ua)) browser = 'Chrome';
  else if (/Safari/.test(ua)) browser = 'Safari';
  else if (/Firefox/.test(ua)) browser = 'Firefox';

  return {
    device_type: isMobile ? 'mobile' : 'desktop',
    os,
    browser,
    supports_fullscreen: supportsFullscreen,
  };
}

export function WaitingRoomClient({ exam, student }: WaitingRoomProps) {
  const router = useRouter();
  const [agreed, setAgreed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStartExam() {
    if (!agreed || starting) return;
    setStarting(true);
    setError(null);

    const deviceInfo = collectClientDeviceInfo();

    // Masuk Fullscreen pada perangkat Desktop tepat di dalam klik pengguna
    if (
      deviceInfo.device_type === 'desktop' &&
      document.documentElement?.requestFullscreen &&
      !document.fullscreenElement
    ) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // Tetap lanjutkan; ruang ujian akan mengelola status fullscreen
      }
    }

    try {
      const res = await fetch(`/api/student/exams/${exam.id}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceInfo }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || 'Tidak dapat memulai sesi ujian');
        setStarting(false);
        return;
      }

      if (json.deviceSessionToken && typeof window !== 'undefined') {
        sessionStorage.setItem(
          `asesmen_device_token_${json.attemptId}`,
          String(json.deviceSessionToken)
        );
      }

      router.push(`/student/attempts/${json.attemptId}`);
    } catch {
      setError('Gagal menghubungi server. Periksa sambungan internet Anda.');
      setStarting(false);
    }
  }

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface">
      <div className="mx-auto flex min-h-screen max-w-xl flex-col bg-light-surface">
        {/* Top Contextual Header (Sesuai baseline Google Stitch + Lucide Icons) */}
        <header className="sticky top-0 z-30 flex items-center gap-gutter-md border-b border-light-outline bg-light-surface-card px-4 py-3 sm:px-gutter-lg sm:py-gutter-md">
          <Link
            href="/student/dashboard"
            aria-label="Kembali ke Beranda"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-light-outline bg-light-surface-card text-light-on-surface hover:bg-light-surface-variant transition-colors duration-state-change"
          >
            <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </Link>
          <h1 className="truncate font-headline text-title-md text-light-on-surface">
            Konfirmasi Mulai Ujian
          </h1>
        </header>

        {/* Main Content */}
        <main className="flex flex-1 flex-col gap-4 sm:gap-gutter-lg px-3 py-4 pb-28 sm:px-gutter-lg sm:py-gutter-xl">
          {error && (
            <div className="rounded border border-rose/30 bg-soft-rose px-4 py-3 text-[13px] text-on-soft-rose">
              {error}
            </div>
          )}

          {/* Exam Summary Card */}
          <section className="flex flex-col gap-gutter-md rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-gutter-xl">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <span className="rounded-full bg-soft-blue px-2.5 py-1 font-label text-label-sm text-on-soft-blue">
                Sesi Siap Dimulai
              </span>
              <span className="font-mono text-label-sm text-slate-muted tabular-nums">
                {student.className}
              </span>
            </div>

            <div>
              <h2 className="font-headline text-[17px] sm:text-[18px] font-semibold text-light-on-surface">
                {exam.title}
              </h2>
              <p className="mt-1 font-body text-body-md text-slate-muted tabular-nums">
                Peserta: {student.name} (NIM {student.identityNumber})
              </p>
              {exam.description && (
                <p className="mt-2 text-[13px] leading-relaxed text-light-on-surface-variant">
                  {exam.description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-gutter-sm border-t border-light-outline pt-gutter-md">
              <div className="flex flex-col gap-0.5 rounded bg-light-surface p-3 sm:p-gutter-md">
                <span className="font-label text-label-sm text-slate-muted">Jumlah</span>
                <span className="font-headline text-title-md text-light-on-surface tabular-nums">
                  {exam.totalQuestions} Soal
                </span>
                <span className="text-[11px] text-slate-muted tabular-nums">
                  {exam.pgCount} PG
                  {exam.essayCount > 0 ? ` · ${exam.essayCount} Essay` : ' · Full PG'}
                </span>
              </div>

              <div className="flex flex-col gap-0.5 rounded bg-light-surface p-3 sm:p-gutter-md">
                <span className="font-label text-label-sm text-slate-muted">Durasi</span>
                <span className="font-headline text-title-md text-light-on-surface tabular-nums">
                  {exam.durationMinutes} Menit
                </span>
                <span className="text-[11px] text-slate-muted">Timer server</span>
              </div>

              <div className="col-span-2 flex items-center justify-between gap-2 rounded bg-light-surface p-3 sm:col-span-1 sm:flex-col sm:items-start sm:gap-0.5 sm:p-gutter-md">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-sm text-slate-muted">Syarat</span>
                  <span className="font-headline text-title-md text-light-on-surface tabular-nums">
                    KKM {exam.passingGrade}
                  </span>
                </div>
                <span className="text-[11px] text-slate-muted tabular-nums">
                  Skala 0–100
                </span>
              </div>
            </div>
          </section>

          {/* Tata Tertib & Ketentuan CBT */}
          <section className="flex flex-col gap-gutter-md rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-gutter-xl">
            <h3 className="font-headline text-title-md text-light-on-surface">
              Tata Tertib &amp; Ketentuan CBT
            </h3>

            <ul className="flex flex-col gap-gutter-md">
              <li className="flex items-start gap-gutter-md">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-soft-rose text-on-soft-rose">
                  <Shield className="h-[18px] w-[18px]" strokeWidth={1.5} />
                </span>
                <p className="font-body text-body-md text-light-on-surface">
                  Dilarang berpindah tab atau keluar dari layar ujian. Batas maksimal
                  pelanggaran adalah{' '}
                  <span className="font-semibold tabular-nums">
                    {exam.maxViolations} kali
                  </span>{' '}
                  sebelum sesi{' '}
                  {exam.violationAction === 'force_submit'
                    ? 'dikumpulkan otomatis'
                    : 'terkunci otomatis'}
                  .
                </p>
              </li>

              <li className="flex items-start gap-gutter-md">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-soft-emerald text-on-soft-emerald">
                  <Cloud className="h-[18px] w-[18px]" strokeWidth={1.5} />
                </span>
                <p className="font-body text-body-md text-light-on-surface">
                  Seluruh jawaban tersimpan otomatis. Jika koneksi terputus, jawaban
                  disimpan sementara di perangkat dan dilanjutkan dari nomor terakhir.
                </p>
              </li>

              <li className="flex items-start gap-gutter-md">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-soft-blue text-on-soft-blue">
                  <BatteryCharging className="h-[18px] w-[18px]" strokeWidth={1.5} />
                </span>
                <p className="font-body text-body-md text-light-on-surface">
                  Pastikan daya baterai mencukupi dan aktifkan mode Jangan Ganggu agar
                  notifikasi tidak memicu pelanggaran.
                </p>
              </li>
            </ul>
          </section>

          {/* Agreement Checkbox (Wajib dicentang sebelum CTA aktif) */}
          <label className="flex cursor-pointer items-start gap-gutter-md rounded-md border border-light-outline bg-light-surface-card p-gutter-lg hover:border-light-outline-strong transition-colors duration-state-change">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded-sm border-light-outline-strong accent-royal-blue focus:ring-royal-blue"
            />
            <span className="font-body text-body-md text-light-on-surface">
              Saya telah membaca dan menyetujui seluruh tata tertib asesmen yang
              berlaku.
            </span>
          </label>
        </main>

        {/* Sticky Bottom CTA */}
        <footer className="fixed bottom-0 left-1/2 z-30 w-full max-w-xl -translate-x-1/2 border-t border-light-outline bg-light-surface-card px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-gutter-lg sm:py-gutter-md">
          <button
            type="button"
            disabled={!agreed || starting}
            onClick={handleStartExam}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded bg-light-primary px-4 py-3 text-light-on-primary hover:bg-royal-blue-hover disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 transition-colors duration-state-change"
          >
            <Play className="h-[18px] w-[18px]" strokeWidth={1.75} />
            <span className="font-label text-label-lg">
              {starting ? 'Menyiapkan Ruang Ujian...' : 'Mulai Ujian Sekarang'}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
}
