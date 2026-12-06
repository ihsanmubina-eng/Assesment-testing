'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Check, Download, Plus, Search, Trash2, Upload } from 'lucide-react';
import { cn, formatDateTimeId } from '@/lib/utils';

const ROLE_LABELS: Record<string, string> = {
  student: 'Mahasiswa',
  teacher: 'Dosen',
  admin: 'Admin',
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  unlock_attempt: 'Buka kunci sesi',
  force_submit_attempt: 'Kumpulkan paksa sesi',
  finalize_grading: 'Finalisasi nilai',
  update_exam_status_ongoing: 'Aktifkan sesi ujian',
  update_exam_status_closed: 'Tutup sesi ujian',
  update_exam_status_published: 'Publikasi ujian',
};

interface MasterDataProps {
  periods: Array<{
    id: number;
    name: string;
    year: number;
    isActive: boolean;
    examsCount: number;
  }>;
  departments: Array<{
    id: number;
    code: string;
    name: string;
    classesCount: number;
    usersCount: number;
  }>;
  classes: Array<{
    id: number;
    departmentId: number;
    departmentCode: string;
    name: string;
    cohortYear: number;
    usersCount: number;
  }>;
  topics: Array<{
    id: number;
    code: string;
    name: string;
    description: string;
    fallbackAdviceLow: string;
    fallbackAdviceMid: string;
    questionsCount: number;
  }>;
  users: Array<{
    id: number;
    identityNumber: string;
    name: string;
    email: string;
    role: string;
    departmentName: string;
    className: string;
    isActive: boolean;
  }>;
  auditLogs: Array<{
    id: number;
    actorName: string;
    action: string;
    subjectType: string;
    subjectId: number;
    createdAt: string;
  }>;
}

export function MasterDataClient({
  periods,
  departments,
  classes,
  topics,
  users,
  auditLogs,
}: MasterDataProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    'periods' | 'departments' | 'topics' | 'users' | 'audit'
  >('periods');
  const [notice, setNotice] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [userSearch, setUserSearch] = useState('');

  // Period Form
  const [newYear, setNewYear] = useState(new Date().getFullYear() + 1);
  const [newPeriodName, setNewPeriodName] = useState('');

  // Department & Class Form
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [clsDeptId, setClsDeptId] = useState(departments[0]?.id ?? 0);
  const [clsName, setClsName] = useState('');
  const [clsCohort, setClsCohort] = useState(2026);

  // Topic Form
  const [topicCode, setTopicCode] = useState('');
  const [topicName, setTopicName] = useState('');
  const [topicLow, setTopicLow] = useState('');
  const [topicMid, setTopicMid] = useState('');

  // User Form
  const [uIdentity, setUIdentity] = useState('');
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uRole, setURole] = useState('student');
  const [uDeptId, setUDeptId] = useState<number>(departments[0]?.id ?? 0);
  const [uClassId, setUClassId] = useState<number>(classes[0]?.id ?? 0);
  const [importSummary, setImportSummary] = useState<string | null>(null);

  const classesForUserDept = useMemo(
    () =>
      uDeptId ? classes.filter((c) => c.departmentId === uDeptId) : classes,
    [classes, uDeptId]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.identityNumber.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.className.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  async function postEntity(payload: Record<string, unknown>) {
    setNotice(null);
    const res = await fetch('/api/admin/master-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice({ tone: 'error', text: json?.error || 'Operasi gagal' });
      return false;
    }
    setNotice({ tone: 'ok', text: 'Data berhasil disimpan.' });
    router.refresh();
    return true;
  }

  async function deleteEntity(entity: string, id: number) {
    if (!confirm('Hapus data master ini?')) return;
    setNotice(null);
    const res = await fetch(
      `/api/admin/master-data?entity=${entity}&id=${id}`,
      { method: 'DELETE' }
    );
    const json = await res.json();
    if (!res.ok) {
      setNotice({
        tone: 'error',
        text: json?.error || 'Tidak dapat menghapus data',
      });
      return;
    }
    setNotice({ tone: 'ok', text: 'Data berhasil dihapus.' });
    router.refresh();
  }

  async function activatePeriod(id: number) {
    await fetch('/api/admin/master-data', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: 'period_activate', id }),
    });
    router.refresh();
  }

  function downloadStudentTemplate() {
    const sample = [
      {
        nim: '2401120',
        nama: 'Bima Arya Nugraha',
        email: 'bima.arya@mhs.ac.id',
        kode_jurusan: departments[0]?.code || 'TI',
        nama_kelas: classes[0]?.name || 'TI-2026-A',
        password_default: 'password123',
      },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(sample),
      'Import_Mahasiswa'
    );
    XLSX.writeFile(wb, 'Template_Import_Mahasiswa_AsesmenMTK.xlsx');
  }

  async function handleImportStudentsExcel(file: File | undefined) {
    if (!file) return;
    setImportSummary('Memproses spreadsheet akun mahasiswa...');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[wb.SheetNames[0]],
      { defval: '' }
    );
    const rows = raw.map((r, i) => ({
      rowNumber: i + 2,
      nim: String(r.nim ?? ''),
      nama: String(r.nama ?? ''),
      email: String(r.email ?? ''),
      kode_jurusan: String(r.kode_jurusan ?? ''),
      nama_kelas: String(r.nama_kelas ?? ''),
      password_default: String(r.password_default || 'password123'),
    }));

    const res = await fetch('/api/admin/users/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows }),
    });
    const json = await res.json();
    setImportSummary(
      `Import selesai: ${json.successCount ?? 0} akun berhasil disimpan, ${
        json.failedCount ?? 0
      } gagal.`
    );
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Tab Navigation */}
      <div className="flex max-w-full gap-1.5 overflow-x-auto rounded-md border border-light-outline bg-light-surface-card p-1.5 sm:flex-wrap">
        {[
          { id: 'periods', label: `Periode (${periods.length})` },
          { id: 'departments', label: `Jurusan & Kelas (${classes.length})` },
          { id: 'topics', label: `Topik & Fallback (${topics.length})` },
          { id: 'users', label: `Akun & Import (${users.length})` },
          { id: 'audit', label: `Audit Log (${auditLogs.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id as typeof activeTab);
              setNotice(null);
            }}
            className={cn(
              'shrink-0 whitespace-nowrap rounded px-3.5 py-2 text-[13px] font-medium transition-colors duration-state-change',
              activeTab === tab.id
                ? 'bg-royal-blue text-white'
                : 'text-light-on-surface-variant hover:bg-light-surface-variant'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && (
        <div
          className={cn(
            'flex items-center justify-between rounded-md border px-4 py-3 text-[13px] font-medium',
            notice.tone === 'error'
              ? 'border-rose/30 bg-soft-rose text-on-soft-rose'
              : 'border-emerald/30 bg-soft-emerald/60 text-on-soft-emerald'
          )}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[12px] underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* TAB 1: PERIODE TAHUNAN */}
      {activeTab === 'periods' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await postEntity({
                entity: 'period',
                year: newYear,
                name: newPeriodName || `Asesmen Kompetensi ${newYear}`,
                isActive: false,
              });
              if (ok) setNewPeriodName('');
            }}
            className="lg:col-span-4 rounded-md border border-light-outline bg-light-surface-card p-5 flex flex-col gap-4 h-fit"
          >
            <h2 className="font-headline text-[16px] font-semibold">
              Tambah Periode Asesmen
            </h2>
            <div>
              <label className="block text-[12px] font-medium text-slate-muted">
                Tahun Periode
              </label>
              <input
                type="number"
                required
                value={newYear}
                onChange={(e) => setNewYear(Number(e.target.value))}
                className="mt-1 h-10 w-full rounded border border-light-outline-strong px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-slate-muted">
                Nama Periode
              </label>
              <input
                type="text"
                value={newPeriodName}
                onChange={(e) => setNewPeriodName(e.target.value)}
                placeholder={`Asesmen Kompetensi ${newYear}`}
                className="mt-1 h-10 w-full rounded border border-light-outline-strong px-3 text-[13px]"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>Simpan Periode</span>
            </button>
          </form>

          <div className="lg:col-span-8 rounded-md border border-light-outline bg-light-surface-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-light-outline bg-light-surface text-[12px] text-slate-muted">
                  <th className="px-5 py-3">Tahun</th>
                  <th className="px-4 py-3">Nama Periode</th>
                  <th className="px-4 py-3">Paket Ujian</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline">
                {periods.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3.5 font-mono font-semibold tabular-nums">
                      {p.year}
                    </td>
                    <td className="px-4 py-3.5 font-medium">{p.name}</td>
                    <td className="px-4 py-3.5 font-mono text-slate-muted tabular-nums">
                      {p.examsCount} paket
                    </td>
                    <td className="px-4 py-3.5">
                      {p.isActive ? (
                        <span className="rounded-full bg-soft-emerald px-2.5 py-0.5 text-[11px] font-medium text-on-soft-emerald">
                          Aktif Default
                        </span>
                      ) : (
                        <span className="text-[12px] text-slate-muted">Arsip</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {!p.isActive && (
                          <button
                            type="button"
                            onClick={() => void activatePeriod(p.id)}
                            className="inline-flex h-8 items-center gap-1 rounded border border-light-outline bg-light-surface px-2.5 text-[12px] font-medium text-royal-blue hover:bg-soft-blue"
                          >
                            <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                            <span>Aktifkan</span>
                          </button>
                        )}
                        {p.examsCount === 0 && !p.isActive && (
                          <button
                            type="button"
                            onClick={() => void deleteEntity('period', p.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-light-outline text-rose hover:bg-soft-rose"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: JURUSAN & KELAS */}
      {activeTab === 'departments' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-md border border-light-outline bg-light-surface-card p-5 flex flex-col gap-4">
            <h2 className="font-headline text-[16px] font-semibold">
              Master Jurusan / Program Studi
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await postEntity({
                  entity: 'department',
                  code: deptCode,
                  name: deptName,
                });
                if (ok) {
                  setDeptCode('');
                  setDeptName('');
                }
              }}
              className="flex flex-col gap-2 sm:flex-row sm:flex-wrap"
            >
              <input
                type="text"
                required
                placeholder="Kode (TI)"
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                className="h-10 w-full sm:w-28 rounded border border-light-outline-strong px-3 font-mono text-[13px]"
              />
              <input
                type="text"
                required
                placeholder="Nama Jurusan Lengkap"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                className="h-10 w-full sm:flex-1 rounded border border-light-outline-strong px-3 text-[13px]"
              />
              <button
                type="submit"
                className="h-10 w-full sm:w-auto rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover"
              >
                Tambah
              </button>
            </form>

            <div className="divide-y divide-light-outline text-[13px]">
              {departments.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <div>
                    <span className="font-mono font-semibold text-royal-blue">
                      {d.code}
                    </span>{' '}
                    — <span className="font-medium">{d.name}</span>
                  </div>
                  <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                    {d.classesCount} kelas · {d.usersCount} akun
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-light-outline bg-light-surface-card p-5 flex flex-col gap-4">
            <h2 className="font-headline text-[16px] font-semibold">
              Master Kelas &amp; Angkatan
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await postEntity({
                  entity: 'class',
                  departmentId: clsDeptId,
                  name: clsName,
                  cohortYear: clsCohort,
                });
                if (ok) setClsName('');
              }}
              className="grid grid-cols-1 gap-2 sm:grid-cols-5"
            >
              <select
                value={clsDeptId}
                onChange={(e) => setClsDeptId(Number(e.target.value))}
                className="h-10 rounded border border-light-outline-strong bg-white px-2.5 text-[13px]"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Nama (TI-2026-C)"
                value={clsName}
                onChange={(e) => setClsName(e.target.value)}
                className="h-10 sm:col-span-2 rounded border border-light-outline-strong px-3 text-[13px]"
              />
              <input
                type="number"
                required
                min={2020}
                max={2040}
                aria-label="Tahun angkatan"
                placeholder="Angkatan"
                value={clsCohort}
                onChange={(e) => setClsCohort(Number(e.target.value))}
                className="h-10 rounded border border-light-outline-strong px-3 font-mono text-[13px]"
              />
              <button
                type="submit"
                className="h-10 rounded bg-royal-blue px-3 text-[13px] font-medium text-white hover:bg-royal-blue-hover"
              >
                Simpan
              </button>
            </form>

            <div className="divide-y divide-light-outline text-[13px]">
              {classes.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <div>
                    <span className="font-mono font-semibold">{c.name}</span>
                    <span className="ml-2 text-[12px] text-slate-muted">
                      ({c.departmentCode} · Angkatan {c.cohortYear})
                    </span>
                  </div>
                  <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                    {c.usersCount} mahasiswa
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TOPIK & TEMPLATE FALLBACK AI */}
      {activeTab === 'topics' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await postEntity({
                entity: 'topic',
                code: topicCode,
                name: topicName,
                fallbackAdviceLow: topicLow,
                fallbackAdviceMid: topicMid,
              });
              if (ok) {
                setTopicCode('');
                setTopicName('');
                setTopicLow('');
                setTopicMid('');
              }
            }}
            className="lg:col-span-5 rounded-md border border-light-outline bg-light-surface-card p-5 flex flex-col gap-3.5 h-fit"
          >
            <h2 className="font-headline text-[16px] font-semibold">
              Tambah Master Topik &amp; Fallback
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                required
                placeholder="Kode (TRG)"
                value={topicCode}
                onChange={(e) => setTopicCode(e.target.value)}
                className="h-10 rounded border border-light-outline-strong px-3 font-mono text-[13px]"
              />
              <input
                type="text"
                required
                placeholder="Nama Topik Matematika"
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
                className="sm:col-span-2 h-10 rounded border border-light-outline-strong px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-slate-muted">
                Template Saran Skor Rendah (&lt;60%)
              </label>
              <textarea
                rows={2}
                required
                value={topicLow}
                onChange={(e) => setTopicLow(e.target.value)}
                placeholder="Saran konkret apabila kuota API AI sedang penuh..."
                className="mt-1 w-full rounded border border-light-outline-strong p-2.5 text-[12px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-slate-muted">
                Template Saran Skor Menengah (60% – 79,99%)
              </label>
              <textarea
                rows={2}
                required
                value={topicMid}
                onChange={(e) => setTopicMid(e.target.value)}
                placeholder="Saran penguatan ketelitian..."
                className="mt-1 w-full rounded border border-light-outline-strong p-2.5 text-[12px]"
              />
            </div>
            <button
              type="submit"
              className="h-10 rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover"
            >
              Simpan Master Topik
            </button>
          </form>

          <div className="lg:col-span-7 flex flex-col gap-3">
            {topics.map((t) => (
              <div
                key={t.id}
                className="rounded-md border border-light-outline bg-light-surface-card p-5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="rounded bg-soft-blue px-2 py-0.5 font-mono text-[12px] font-semibold text-on-soft-blue">
                      {t.code}
                    </span>
                    <span className="ml-2 font-headline text-[15px] font-semibold">
                      {t.name}
                    </span>
                  </div>
                  <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                    {t.questionsCount} soal terkait
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 text-[12px]">
                  <div className="rounded border border-rose/20 bg-soft-rose/40 p-2.5">
                    <div className="font-semibold text-on-soft-rose">
                      Fallback &lt;60%:
                    </div>
                    <div className="mt-0.5 text-light-on-surface-variant">
                      {t.fallbackAdviceLow || '—'}
                    </div>
                  </div>
                  <div className="rounded border border-light-outline bg-light-surface p-2.5">
                    <div className="font-semibold text-light-on-surface">
                      Fallback 60–79,9%:
                    </div>
                    <div className="mt-0.5 text-light-on-surface-variant">
                      {t.fallbackAdviceMid || '—'}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: AKUN, IMPORT MAHASISWA & AUDIT LOG */}
      {activeTab === 'users' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Manual User Create */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await postEntity({
                  entity: 'user',
                  identityNumber: uIdentity,
                  name: uName,
                  email: uEmail,
                  role: uRole,
                  departmentId: uRole === 'admin' ? null : uDeptId,
                  academicClassId: uRole === 'student' ? uClassId : null,
                  password: 'password123',
                });
                if (ok) {
                  setUIdentity('');
                  setUName('');
                  setUEmail('');
                }
              }}
              className="rounded-md border border-light-outline bg-light-surface-card p-5 flex flex-col gap-3"
            >
              <h2 className="font-headline text-[16px] font-semibold">
                Tambah Akun Pengguna Baru
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  placeholder="NIM / NIP"
                  value={uIdentity}
                  onChange={(e) => setUIdentity(e.target.value)}
                  className="h-10 rounded border border-light-outline-strong px-3 text-[13px]"
                />
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value)}
                  className="h-10 rounded border border-light-outline-strong bg-white px-3 text-[13px]"
                >
                  <option value="student">Mahasiswa (student)</option>
                  <option value="teacher">Dosen / Guru (teacher)</option>
                  <option value="admin">Administrator (admin)</option>
                </select>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  placeholder="Nama Lengkap"
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  className="h-10 rounded border border-light-outline-strong px-3 text-[13px]"
                />
                <input
                  type="email"
                  required
                  placeholder="Email Institusi"
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  className="h-10 rounded border border-light-outline-strong px-3 text-[13px]"
                />
              </div>
              {uRole !== 'admin' && (
                <div
                  className={cn(
                    'grid gap-2.5 grid-cols-1',
                    uRole === 'student' && 'sm:grid-cols-2'
                  )}
                >
                  <select
                    value={uDeptId}
                    onChange={(e) => {
                      const nextDeptId = Number(e.target.value);
                      setUDeptId(nextDeptId);
                      const firstClass = classes.find(
                        (c) => c.departmentId === nextDeptId
                      );
                      if (firstClass) setUClassId(firstClass.id);
                    }}
                    className="h-10 rounded border border-light-outline-strong bg-white px-3 text-[13px]"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                  {uRole === 'student' && (
                    <select
                      value={uClassId}
                      onChange={(e) => setUClassId(Number(e.target.value))}
                      className="h-10 rounded border border-light-outline-strong bg-white px-3 text-[13px]"
                    >
                      {classesForUserDept.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
              <button
                type="submit"
                className="h-10 rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover"
              >
                Simpan Akun (Default Sandi: password123)
              </button>
            </form>

            {/* Mass Student Excel Import */}
            <div className="rounded-md border border-light-outline bg-light-surface-card p-5 flex flex-col justify-between gap-4">
              <div>
                <h2 className="font-headline text-[16px] font-semibold">
                  Import Massal Mahasiswa (.xlsx)
                </h2>
                <p className="mt-1 text-[13px] text-slate-muted">
                  Kolom standar: <code className="font-mono">nim, nama, email, kode_jurusan, nama_kelas, password_default</code>.
                </p>

                <button
                  type="button"
                  onClick={downloadStudentTemplate}
                  className="mt-3 inline-flex items-center gap-1.5 rounded border border-light-outline bg-light-surface px-3 py-2 text-[12px] font-medium text-royal-blue hover:bg-soft-blue"
                >
                  <Download className="h-4 w-4" strokeWidth={1.5} />
                  <span>Unduh Template Akun .xlsx</span>
                </button>
              </div>

              <div>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded border border-dashed border-light-outline-strong bg-light-surface p-4 text-[13px] font-medium text-light-on-surface hover:border-royal-blue">
                  <Upload className="h-4 w-4 text-royal-blue" strokeWidth={1.5} />
                  <span>Pilih File Excel Mahasiswa untuk Import</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    onChange={(e) =>
                      void handleImportStudentsExcel(e.target.files?.[0])
                    }
                  />
                </label>
                {importSummary && (
                  <p className="mt-2 text-[12px] font-medium text-emerald">
                    {importSummary}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Users Table */}
          <div className="overflow-hidden rounded-md border border-light-outline bg-light-surface-card">
            <div className="flex flex-col gap-3 border-b border-light-outline px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
              <span className="font-headline text-[15px] font-semibold">
                Daftar Akun Terdaftar ({filteredUsers.length})
              </span>
              <div className="relative w-full sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-muted"
                  strokeWidth={1.5}
                />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari NIM, NIP, atau nama"
                  className="h-9 w-full rounded border border-light-outline bg-white pl-8 pr-3 text-[13px] focus:border-royal-blue focus:outline-none"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-light-outline bg-light-surface text-[12px] text-slate-muted">
                    <th className="px-6 py-2.5">NIM / NIP</th>
                    <th className="px-4 py-2.5">Nama</th>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Peran</th>
                    <th className="px-4 py-2.5">Kelas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline">
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="px-6 py-3 font-mono text-[12px]">
                        {u.identityNumber}
                      </td>
                      <td className="px-4 py-3 font-medium">{u.name}</td>
                      <td className="px-4 py-3 text-slate-muted">{u.email}</td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-light-surface-variant px-2 py-0.5 text-[11px] font-medium text-light-on-surface-variant">
                          {ROLE_LABELS[u.role] ?? u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-slate-muted">
                        {u.className}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: AUDIT LOG SISTEM */}
      {activeTab === 'audit' && (
        <div className="overflow-hidden rounded-md border border-light-outline bg-light-surface-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline px-4 py-4 sm:px-6">
            <div>
              <h2 className="font-headline text-[16px] font-semibold">
                Log Aktivitas Kritis Sistem
              </h2>
              <p className="text-[12px] text-slate-muted">
                Riwayat pembukaan kunci sesi, pengumpulan paksa, perubahan status ujian, dan finalisasi nilai
              </p>
            </div>
            <span className="font-mono text-[12px] text-slate-muted tabular-nums">
              {auditLogs.length} catatan terakhir
            </span>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-slate-muted">
              Belum ada aktivitas kritis yang tercatat.
            </div>
          ) : (
            <div className="divide-y divide-light-outline text-[13px]">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-6 py-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-soft-blue px-2 py-0.5 text-[11px] font-medium text-on-soft-blue">
                      {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                    </span>
                    <span className="text-light-on-surface">
                      oleh <span className="font-medium">{log.actorName}</span> ·{' '}
                      <span className="font-mono text-[12px] text-slate-muted">
                        {log.subjectType} #{log.subjectId}
                      </span>
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-muted tabular-nums">
                    {formatDateTimeId(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
