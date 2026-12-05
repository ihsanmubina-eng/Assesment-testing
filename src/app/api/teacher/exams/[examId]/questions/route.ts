import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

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
    return NextResponse.json({ error: 'Ujian tidak ditemukan' }, { status: 404 });
  }

  const body = await request.json();
  const type = body?.type === 'essay' ? 'essay' : 'pg';
  const topicId = Number(body?.topicId ?? 0);
  const weight = Math.max(0.5, Number(body?.weight ?? 10));
  const questionText = String(body?.questionText ?? '').trim();
  const imagePath = body?.imagePath ? String(body.imagePath).trim() : null;

  if (!topicId || !questionText) {
    return NextResponse.json(
      { error: 'Topik dan narasi pertanyaan wajib diisi' },
      { status: 400 }
    );
  }

  const optionsInput: Array<{ label: string; optionText: string }> = Array.isArray(
    body?.options
  )
    ? body.options
        .filter((o: { optionText?: string }) => String(o?.optionText ?? '').trim() !== '')
        .map((o: { label: string; optionText: string }) => ({
          label: String(o.label).toUpperCase().slice(0, 1),
          optionText: String(o.optionText).trim(),
        }))
    : [];

  if (type === 'pg') {
    if (optionsInput.length < 4) {
      return NextResponse.json(
        { error: 'Soal Pilihan Ganda wajib memiliki minimal opsi A sampai D' },
        { status: 400 }
      );
    }
    const correctLabel = String(body?.correctOptionLabel ?? '').toUpperCase();
    if (!optionsInput.some((o) => o.label === correctLabel)) {
      return NextResponse.json(
        { error: 'Kunci jawaban PG harus sesuai dengan salah satu opsi yang terisi' },
        { status: 400 }
      );
    }
  }

  const orderNumber = Number(body?.orderNumber) || exam._count.questions + 1;

  const created = await prisma.question.create({
    data: {
      examId: eId,
      topicId,
      orderNumber,
      type,
      questionText,
      imagePath,
      weight,
      correctOptionLabel:
        type === 'pg' ? String(body.correctOptionLabel).toUpperCase().slice(0, 1) : null,
      essayRubric: type === 'essay' && body?.essayRubric ? String(body.essayRubric) : null,
      options: type === 'pg' ? { create: optionsInput } : undefined,
    },
    include: { options: true, topic: true },
  });

  return NextResponse.json({ question: created });
}
