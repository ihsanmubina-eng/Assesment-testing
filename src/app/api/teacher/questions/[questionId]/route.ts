import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function PUT(
  request: Request,
  context: { params: Promise<{ questionId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { questionId } = await context.params;
  const id = Number(questionId);
  const existing = await prisma.question.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Soal tidak ditemukan' }, { status: 404 });
  }

  const body = await request.json();
  const type = body?.type === 'essay' ? 'essay' : 'pg';
  const topicId = Number(body?.topicId ?? existing.topicId);
  const weight = Math.max(0.5, Number(body?.weight ?? existing.weight));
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

  if (type === 'pg' && optionsInput.length < 4) {
    return NextResponse.json(
      { error: 'Soal Pilihan Ganda wajib memiliki minimal opsi A sampai D' },
      { status: 400 }
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.questionOption.deleteMany({ where: { questionId: id } });
    return tx.question.update({
      where: { id },
      data: {
        topicId,
        type,
        weight,
        questionText,
        imagePath,
        orderNumber: body?.orderNumber ? Number(body.orderNumber) : existing.orderNumber,
        correctOptionLabel:
          type === 'pg'
            ? String(body?.correctOptionLabel ?? 'A').toUpperCase().slice(0, 1)
            : null,
        essayRubric: type === 'essay' && body?.essayRubric ? String(body.essayRubric) : null,
        options: type === 'pg' ? { create: optionsInput } : undefined,
      },
      include: { options: true, topic: true },
    });
  });

  return NextResponse.json({ question: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ questionId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { questionId } = await context.params;
  await prisma.question.delete({ where: { id: Number(questionId) } });
  return NextResponse.json({ ok: true });
}
