import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const periodId = Number(searchParams.get('periodId') ?? 0);
  const departmentId = Number(searchParams.get('departmentId') ?? 0);
  const classId = Number(searchParams.get('classId') ?? 0);
  const examId = Number(searchParams.get('examId') ?? 0);

  const topics = await prisma.topic.findMany({ orderBy: { code: 'asc' } });

  const attempts = await prisma.examAttempt.findMany({
    where: {
      ...(examId ? { examId } : {}),
      exam: periodId ? { periodId } : undefined,
      user: {
        ...(departmentId ? { departmentId } : {}),
        ...(classId ? { academicClassId: classId } : {}),
      },
    },
    include: {
      user: { include: { department: true, academicClass: true } },
      exam: { include: { period: true } },
      topicScores: { include: { topic: true } },
      violations: { orderBy: { occurredAt: 'asc' } },
    },
    orderBy: [{ examId: 'desc' }, { finalPercentage: 'desc' }],
  });

  // Sheet 1: Rekap Nilai & Kelulusan
  const sheet1Rows = attempts.map((a, idx) => {
    const weakest = [...a.topicScores]
      .filter((t) => t.percentage < 60)
      .sort((x, y) => x.percentage - y.percentage)
      .map((t) => `${t.topic.name} (${t.percentage}%)`)
      .join(', ');

    return {
      No: idx + 1,
      Periode: a.exam.period.year,
      'Paket Ujian': a.exam.title,
      NIM: a.user.identityNumber,
      'Nama Mahasiswa': a.user.name,
      Jurusan: a.user.department?.name ?? '-',
      Kelas: a.user.academicClass?.name ?? '-',
      'Status Sesi': a.status,
      'Skor Akhir (%)': a.finalPercentage ?? '-',
      KKM: a.exam.passingGrade,
      Kelulusan:
        a.status !== 'graded'
          ? 'Menunggu Koreksi'
          : a.isPassed
          ? 'LULUS'
          : 'TIDAK LULUS',
      'Topik Perlu Penguatan (<60%)': weakest || '-',
      'Jumlah Pelanggaran': a.violationCount,
    };
  });

  // Sheet 2: Matriks Skor per Topik
  const sheet2Rows = attempts.map((a) => {
    const scoreByCode = new Map(a.topicScores.map((ts) => [ts.topic.code, ts.percentage]));
    const row: Record<string, string | number> = {
      NIM: a.user.identityNumber,
      'Nama Mahasiswa': a.user.name,
      Kelas: a.user.academicClass?.name ?? '-',
      'Paket Ujian': a.exam.title,
    };
    for (const t of topics) {
      const val = scoreByCode.get(t.code);
      row[`${t.code} - ${t.name} (%)`] = val !== undefined ? val : '-';
    }
    row['Nilai Akhir (%)'] = a.finalPercentage ?? '-';
    return row;
  });

  // Sheet 3: Rekap Log Pelanggaran
  const sheet3Rows: Array<Record<string, string | number>> = [];
  for (const a of attempts) {
    for (const v of a.violations) {
      sheet3Rows.push({
        NIM: a.user.identityNumber,
        'Nama Mahasiswa': a.user.name,
        Kelas: a.user.academicClass?.name ?? '-',
        'Paket Ujian': a.exam.title,
        'Strike Ke': v.strikeNumber,
        'Jenis Pelanggaran': v.violationType,
        'Waktu Kejadian': v.occurredAt.toISOString(),
        'Status Pembukaan Kunci': a.unlockReason ? `Dibuka: ${a.unlockReason}` : '-',
      });
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      sheet1Rows.length ? sheet1Rows : [{ Info: 'Belum ada data pengerjaan pada filter ini' }]
    ),
    'Rekap Nilai & Kelulusan'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      sheet2Rows.length ? sheet2Rows : [{ Info: 'Belum ada matriks skor topik' }]
    ),
    'Matriks Skor Topik'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      sheet3Rows.length ? sheet3Rows : [{ Info: 'Tidak ada insiden pelanggaran tercatat' }]
    ),
    'Log Pelanggaran'
  );

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="Rekap_Analitik_AsesmenMTK.xlsx"',
    },
  });
}
