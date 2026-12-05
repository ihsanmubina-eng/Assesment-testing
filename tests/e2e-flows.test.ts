import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';

const BASE = 'http://localhost:3088';

class CookieJar {
  private cookies = new Map<string, string>();

  updateFromHeaders(headers: Headers) {
    const rawList =
      typeof headers.getSetCookie === 'function'
        ? headers.getSetCookie()
        : headers.get('set-cookie')
        ? [headers.get('set-cookie')!]
        : [];
    for (const raw of rawList) {
      const pair = raw.split(';')[0];
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        this.cookies.set(name, val);
      }
    }
  }

  headerValue() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async fetch(path: string, init?: RequestInit): Promise<Response> {
    const headers = new Headers(init?.headers);
    const cookieStr = this.headerValue();
    if (cookieStr) headers.set('Cookie', cookieStr);
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      headers,
      redirect: 'manual',
    });
    this.updateFromHeaders(res.headers);
    return res;
  }
}

async function loginAs(identifier: string, password = 'password123'): Promise<CookieJar> {
  const jar = new CookieJar();
  const csrfRes = await jar.fetch('/api/auth/csrf');
  const csrfJson = await csrfRes.json();
  assert.ok(csrfJson.csrfToken, 'CSRF token diterima');

  const body = new URLSearchParams({
    csrfToken: csrfJson.csrfToken,
    identifier,
    password,
    json: 'true',
  });

  await jar.fetch('/api/auth/callback/credentials', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const sessionRes = await jar.fetch('/api/auth/session');
  const session = await sessionRes.json();
  assert.ok(session?.user?.identityNumber, `Login berhasil untuk ${identifier}`);
  return jar;
}

async function runE2E() {
  console.log('1. Menguji autentikasi Multi-Identitas (NIM, NIP, Admin)...');
  const studentJar = await loginAs('2401082'); // Raka Pratama
  const teacherJar = await loginAs('NIP-19880412'); // Dosen
  const adminJar = await loginAs('ADM-001'); // Admin

  console.log('2. Menguji proteksi RBAC (Mahasiswa dilarang akses endpoint Guru/Admin)...');
  const forbiddenAdmin = await studentJar.fetch('/api/admin/master-data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ entity: 'department', code: 'X', name: 'X' }),
  });
  assert.equal(forbiddenAdmin.status, 403);

  console.log('3. Menguji render halaman Mahasiswa (Beranda, Ruang Tunggu, Rapor Dual-View)...');
  const stuDash = await studentJar.fetch('/student/dashboard');
  assert.equal(stuDash.status, 200);
  const stuDashHtml = await stuDash.text();
  assert.ok(stuDashHtml.includes('Asesmen Matematika 2026'));

  console.log('4. Menguji alur penuh CBT Full PG -> Auto-Save -> Heartbeat -> Violation -> Submit Instan -> Rapor...');
  const examsPageRes = await teacherJar.fetch('/teacher/exams');
  assert.equal(examsPageRes.status, 200);

  // Cari ID paket Full PG via live-status / seed urutan ke-2
  // Kita mulai sesi pada paket Full PG (urutan exam ke-2)
  let quickExamId = 0;
  for (let candidateId = 1; candidateId <= 15; candidateId += 1) {
    const check = await teacherJar.fetch(`/api/teacher/exams/${candidateId}/live-status`);
    if (check.status === 200) {
      const j = await check.json();
      if (String(j.exam.title).includes('Full PG')) {
        quickExamId = j.exam.id;
        break;
      }
    }
  }
  assert.ok(quickExamId > 0, 'Paket Full PG ditemukan');

  // Buka Ruang Tunggu terlebih dulu
  const waitingRes = await studentJar.fetch(`/student/exams/${quickExamId}/waiting`);
  assert.equal(waitingRes.status, 200);
  const waitingHtml = await waitingRes.text();
  assert.ok(waitingHtml.includes('Konfirmasi Mulai Ujian'));

  // Mulai ujian
  const startRes = await studentJar.fetch(`/api/student/exams/${quickExamId}/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deviceInfo: { device_type: 'desktop', os: 'Linux', browser: 'Chrome', supports_fullscreen: true },
    }),
  });
  assert.equal(startRes.status, 200);
  const startData = await startRes.json();
  const attemptId = startData.attemptId;
  assert.ok(attemptId > 0);

  // Buka Ruang Ujian CBT
  const roomRes = await studentJar.fetch(`/student/attempts/${attemptId}`);
  assert.equal(roomRes.status, 200);

  // Heartbeat
  const hbRes = await studentJar.fetch(`/api/attempts/${attemptId}/heartbeat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceSessionToken: startData.deviceSessionToken }),
  });
  const hbData = await hbRes.json();
  assert.equal(hbData.status, 'in_progress');
  assert.ok(hbData.remainingSeconds > 0);

  // Catat 1 pelanggaran -> status warn (1/3)
  const vioRes = await studentJar.fetch(`/api/attempts/${attemptId}/violations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ violationType: 'tab_switch' }),
  });
  const vioData = await vioRes.json();
  assert.equal(vioData.action, 'warn');
  assert.equal(vioData.strike, 1);

  // Submit Full PG -> wajib langsung berstatus graded!
  const subRes = await studentJar.fetch(`/api/attempts/${attemptId}/submit`, {
    method: 'POST',
  });
  const subData = await subRes.json();
  assert.equal(subData.status, 'graded');
  assert.equal(subData.redirectUrl, `/student/reports/${attemptId}`);

  // Akses Rapor & AI Feedback hasil auto-grade
  const repRes = await studentJar.fetch(`/student/reports/${attemptId}`);
  assert.equal(repRes.status, 200);
  const aiRes = await studentJar.fetch(`/api/attempts/${attemptId}/ai-status`);
  const aiData = await aiRes.json();
  assert.equal(aiData.status, 'completed');
  assert.ok(Array.isArray(aiData.feedback.recommendations));

  console.log('5. Menguji Monitoring Live & Unlock Sesi Peserta Terkunci (Nadia)...');
  let mainExamId = 0;
  let lockedAttemptId = 0;
  for (let candidateId = 1; candidateId <= 15; candidateId += 1) {
    const check = await teacherJar.fetch(`/api/teacher/exams/${candidateId}/live-status`);
    if (check.status === 200) {
      const j = await check.json();
      if (j.exam.title === 'Asesmen Matematika 2026') {
        mainExamId = j.exam.id;
        const lockedRow = j.participants.find(
          (p: { status: string }) => p.status === 'locked'
        );
        if (lockedRow) lockedAttemptId = lockedRow.attemptId;
        break;
      }
    }
  }
  assert.ok(mainExamId > 0 && lockedAttemptId > 0, 'Peserta terkunci ditemukan di Live Monitor');

  const unlockRes = await teacherJar.fetch(
    `/api/teacher/attempts/${lockedAttemptId}/unlock`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Verifikasi kendala notifikasi pengawas' }),
    }
  );
  assert.equal(unlockRes.status, 200);

  console.log('6. Menguji Export Excel Analitik Multi-Sheet (3 Sheet)...');
  const excelRes = await adminJar.fetch('/api/exports/analytics/excel');
  assert.equal(excelRes.status, 200);
  const excelBuf = Buffer.from(await excelRes.arrayBuffer());
  const wb = XLSX.read(excelBuf, { type: 'buffer' });
  assert.deepEqual(wb.SheetNames, [
    'Rekap Nilai & Kelulusan',
    'Matriks Skor Topik',
    'Log Pelanggaran',
  ]);

  console.log('7. Menguji render halaman Guru & Admin (Dashboard, Koreksi Essay, Data Master)...');
  for (const path of ['/dashboard', '/teacher/grading', '/admin/master-data']) {
    const r = await adminJar.fetch(path);
    assert.equal(r.status, 200, `Halaman ${path} merender HTTP 200`);
  }

  console.log('PASS E2E: Seluruh 6 pipeline kritis & 12 rute layar berjalan mulus!');
}

runE2E().catch((err) => {
  console.error('E2E FAIL:', err);
  process.exit(1);
});
