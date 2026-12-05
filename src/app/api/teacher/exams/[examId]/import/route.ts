import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

interface ClientImportRow {
  rowNumber: number;
  no?: number;
  tipe_soal: string;
  kategori_topik: string;
  bobot_nilai: number;
  gambar?: string | null;
  imageUrl?: string | null;
  imageError?: string | null;
  soal: string;
  opsi_a?: string;
  opsi_b?: string;
  opsi_c?: string;
  opsi_d?: string;
  opsi_e?: string;
  kunci_jawaban?: string;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { examId } = await context.params;
  const eId = Number(examId);

  const exam = await prisma.exam.findUnique({
    where: { id: eId },
    include: { _count: { select: { questions: true } } },
  });

  if (!exam) {
    return NextResponse.json({ error: 'Paket ujian tidak ditemukan' }, { status: 404 });
  }

  const body = await request.json();
  const excelFilename = String(body?.excelFilename ?? 'import.xlsx');
  const zipFilename = body?.zipFilename ? String(body.zipFilename) : null;
  const rows: ClientImportRow[] = Array.isArray(body?.rows) ? body.rows : [];

  const topics = await prisma.topic.findMany({ where: { isActive: true } });
  const topicByKey = new Map<string, number>();
  for (const t of topics) {
    topicByKey.set(t.code.toLowerCase(), t.id);
    topicByKey.set(t.name.toLowerCase(), t.id);
  }

  const errorLog: Array<{ row: number; column: string; message: string }> = Array.isArray(
    body?.preErrors
  )
    ? [...body.preErrors]
    : [];

  let currentOrder = exam._count.questions;
  let successRows = 0;

  for (const r of rows) {
    const rowNum = Number(r.rowNumber || 0);
    if (r.imageError) {
      errorLog.push({ row: rowNum, column: 'gambar', message: r.imageError });
      continue;
    }

    const tipe = String(r.tipe_soal ?? '').trim().toLowerCase();
    if (tipe !== 'pg' && tipe !== 'essay') {
      errorLog.push({
        row: rowNum,
        column: 'tipe_soal',
        message: "Kolom tipe_soal wajib bernilai 'pg' atau 'essay'.",
      });
      continue;
    }

    const topicKey = String(r.kategori_topik ?? '').trim().toLowerCase();
    const topicId = topicByKey.get(topicKey);
    if (!topicId) {
      errorLog.push({
        row: rowNum,
        column: 'kategori_topik',
        message: `Topik '${r.kategori_topik || ''}' belum terdaftar di Data Master.`,
      });
      continue;
    }

    const weight = Number(r.bobot_nilai);
    if (!Number.isFinite(weight) || weight <= 0) {
      errorLog.push({
        row: rowNum,
        column: 'bobot_nilai',
        message: 'Bobot nilai harus berupa angka positif.',
      });
      continue;
    }

    const soal = String(r.soal ?? '').trim();
    if (!soal) {
      errorLog.push({
        row: rowNum,
        column: 'soal',
        message: 'Teks pertanyaan tidak boleh kosong.',
      });
      continue;
    }

    if (tipe === 'pg') {
      const opts = [
        { label: 'A', optionText: String(r.opsi_a ?? '').trim() },
        { label: 'B', optionText: String(r.opsi_b ?? '').trim() },
        { label: 'C', optionText: String(r.opsi_c ?? '').trim() },
        { label: 'D', optionText: String(r.opsi_d ?? '').trim() },
        ...(String(r.opsi_e ?? '').trim()
          ? [{ label: 'E', optionText: String(r.opsi_e ?? '').trim() }]
          : []),
      ];

      if (opts.slice(0, 4).some((o) => !o.optionText)) {
        errorLog.push({
          row: rowNum,
          column: 'opsi_a..opsi_d',
          message: 'Opsi A sampai D wajib diisi untuk soal PG.',
        });
        continue;
      }

      const key = String(r.kunci_jawaban ?? '').trim().toUpperCase();
      if (!opts.some((o) => o.label === key)) {
        errorLog.push({
          row: rowNum,
          column: 'kunci_jawaban',
          message: `Kunci jawaban '${key}' tidak cocok dengan opsi A–E yang tersedia.`,
        });
        continue;
      }

      currentOrder += 1;
      await prisma.question.create({
        data: {
          examId: eId,
          topicId,
          orderNumber: Number(r.no) || currentOrder,
          type: 'pg',
          questionText: soal,
          imagePath: r.imageUrl ?? null,
          weight,
          correctOptionLabel: key,
          options: { create: opts },
        },
      });
      successRows += 1;
    } else {
      currentOrder += 1;
      await prisma.question.create({
        data: {
          examId: eId,
          topicId,
          orderNumber: Number(r.no) || currentOrder,
          type: 'essay',
          questionText: soal,
          imagePath: r.imageUrl ?? null,
          weight,
          essayRubric: r.kunci_jawaban ? String(r.kunci_jawaban).trim() : null,
        },
      });
      successRows += 1;
    }
  }

  const failedRows = errorLog.length;
  const batch = await prisma.examImportBatch.create({
    data: {
      examId: eId,
      uploadedById: user.id,
      excelFilename,
      zipFilename,
      totalRows: rows.length,
      successRows,
      failedRows,
      status: 'completed',
      errorLog: errorLog as unknown as object,
    },
  });

  return NextResponse.json({
    batch,
    successRows,
    failedRows,
    errorLog,
  });
}
