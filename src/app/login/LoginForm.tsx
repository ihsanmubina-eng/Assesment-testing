'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Lock, Sigma, UserCheck } from 'lucide-react';

const DEMO_ACCOUNTS = [
  {
    roleLabel: 'Mahasiswa (Siap Ujian)',
    name: 'Raka Pratama · TI-2026-A',
    identifier: '2401082',
    password: 'password123',
  },
  {
    roleLabel: 'Dosen Pengampu',
    name: 'Ir. Budi Santoso, M.Mat',
    identifier: 'NIP-19880412',
    password: 'password123',
  },
  {
    roleLabel: 'Admin Akademik',
    name: 'Dr. Hendra Wijaya, M.Kom',
    identifier: 'ADM-001',
    password: 'password123',
  },
  {
    roleLabel: 'Mahasiswa (Sesi Terkunci)',
    name: 'Nadia Putri · 3/3 Strike',
    identifier: '2401085',
    password: 'password123',
  },
];

export function LoginForm() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('2401082');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await signIn('credentials', {
      identifier: identifier.trim(),
      password,
      redirect: false,
    });

    if (res?.error) {
      setError('NIM/NIP/Email atau kata sandi tidak sesuai.');
      setLoading(false);
      return;
    }

    router.push('/');
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-light-surface flex flex-col justify-center px-3 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div className="mx-auto grid w-full max-w-5xl gap-6 lg:gap-8 lg:grid-cols-12 lg:items-center">
        {/* Mobile-only compact brand header so Login Form appears immediately above the fold */}
        <div className="flex items-center justify-between lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded bg-royal-blue text-white">
              <Sigma className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <div className="font-headline text-[17px] font-semibold leading-tight text-light-on-surface">
                AsesmenMTK
              </div>
              <div className="text-[11px] text-slate-muted">
                Asesmen Kompetensi Matematika
              </div>
            </div>
          </div>
          <span className="rounded bg-soft-blue px-2 py-0.5 font-mono text-[11px] font-medium text-on-soft-blue">
            Periode 2026
          </span>
        </div>

        {/* Left Context & Product Preview (below Login card on mobile, left column on desktop) */}
        <div className="order-2 lg:order-1 lg:col-span-7 flex flex-col gap-5 sm:gap-6">
          <div className="hidden lg:flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded bg-royal-blue text-white">
              <Sigma className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <span className="font-headline text-[18px] font-semibold text-light-on-surface">
                AsesmenMTK
              </span>
              <span className="ml-2 rounded bg-soft-blue px-2 py-0.5 font-mono text-[11px] font-medium text-on-soft-blue">
                Periode 2026
              </span>
            </div>
          </div>

          <div className="max-w-xl">
            <h1 className="font-headline text-[22px] sm:text-[32px] lg:text-[36px] font-semibold leading-[1.2] tracking-[-0.02em] text-light-on-surface">
              Evaluasi kompetensi Matematika tahunan bagi mahasiswa dan pengampu
            </h1>
            <p className="mt-2.5 sm:mt-3 text-[14px] sm:text-[15px] leading-relaxed text-light-on-surface-variant">
              Ruang ujian terproteksi dengan sinkronisasi waktu server, koreksi
              otomatis Pilihan Ganda dan Essay terstruktur, serta pemetaan
              penguasaan topik lintas angkatan.
            </p>
          </div>

          {/* Product Preview Card (Real data moment, quiet chrome) */}
          <div className="rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline pb-3">
              <span className="text-[13px] font-medium text-light-on-surface">
                Ringkasan Peta Penguasaan Topik · Kohort 2026
              </span>
              <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                KKM 70,0%
              </span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
              {[
                { name: 'Aljabar Linear', val: '84,0%', note: 'Baik', tone: 'text-emerald' },
                { name: 'Probabilitas', val: '76,5%', note: 'Cukup', tone: 'text-royal-blue' },
                { name: 'Kalkulus Dasar', val: '54,2%', note: 'Perlu penguatan', tone: 'text-rose' },
              ].map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between rounded border border-light-outline bg-light-surface p-3 sm:block"
                >
                  <div>
                    <div className="text-[12px] text-slate-muted">{item.name}</div>
                    <div className={`mt-0.5 text-[12px] font-medium sm:hidden ${item.tone}`}>
                      {item.note}
                    </div>
                  </div>
                  <div className="sm:mt-1 font-headline text-[19px] sm:text-[20px] font-semibold text-light-on-surface tabular-nums">
                    {item.val}
                  </div>
                  <div className={`mt-0.5 hidden text-[12px] font-medium sm:block ${item.tone}`}>
                    {item.note}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-slate-muted">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald" strokeWidth={1.5} />
                Simpan jawaban otomatis saat koneksi terputus
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-4 w-4 shrink-0 text-royal-blue" strokeWidth={1.5} />
                Pengawasan pindah tab &amp; kunci sesi adaptif
              </span>
            </div>
          </div>
        </div>

        {/* Right Login Card (first on mobile so users don't scroll past hero) */}
        <div className="order-1 lg:order-2 lg:col-span-5">
          <div className="rounded-md border border-light-outline bg-light-surface-card p-5 sm:p-7">
            <h2 className="font-headline text-[20px] font-semibold text-light-on-surface">
              Masuk ke Akun
            </h2>
            <p className="mt-1 text-[13px] text-slate-muted">
              Gunakan NIM, NIP, atau alamat email institusi Anda
            </p>

            <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
              {error && (
                <div className="rounded border border-rose/30 bg-soft-rose px-3.5 py-2.5 text-[13px] text-on-soft-rose">
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="identifier"
                  className="block text-[13px] font-medium text-light-on-surface"
                >
                  NIM / NIP / Email
                </label>
                <input
                  id="identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Contoh: 2401082 atau dosen@asesmenmtk.ac.id"
                  className="mt-1.5 h-11 w-full rounded border border-light-outline-strong bg-white px-3.5 text-[14px] text-light-on-surface placeholder:text-slate-muted focus:border-royal-blue focus:outline-none focus:ring-2 focus:ring-royal-blue/20"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-[13px] font-medium text-light-on-surface"
                >
                  Kata Sandi
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="mt-1.5 h-11 w-full rounded border border-light-outline-strong bg-white px-3.5 text-[14px] text-light-on-surface placeholder:text-slate-muted focus:border-royal-blue focus:outline-none focus:ring-2 focus:ring-royal-blue/20"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-1 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded bg-royal-blue px-4 py-2.5 text-[14px] font-medium text-white hover:bg-royal-blue-hover disabled:opacity-60 transition-colors duration-state-change"
              >
                <span>{loading ? 'Memverifikasi kredensial...' : 'Masuk Sekarang'}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </form>

            {/* Quick-Fill Demo Switcher for Prototype Evaluation */}
            <div className="mt-6 border-t border-light-outline pt-4">
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-slate-muted">
                <UserCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Akses Cepat Prototipe (Klik untuk isi otomatis)</span>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const selected = identifier === acc.identifier;
                  return (
                    <button
                      key={acc.identifier}
                      type="button"
                      onClick={() => {
                        setIdentifier(acc.identifier);
                        setPassword(acc.password);
                        setError(null);
                      }}
                      className={`rounded border p-2.5 text-left transition-colors duration-state-change ${
                        selected
                          ? 'border-royal-blue bg-soft-blue/60'
                          : 'border-light-outline bg-light-surface hover:bg-light-surface-variant'
                      }`}
                    >
                      <div className="text-[12px] font-medium text-light-on-surface">
                        {acc.roleLabel}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-muted">
                        {acc.name}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-royal-blue">
                        {acc.identifier}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
