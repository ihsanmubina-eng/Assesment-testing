import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

interface SingleAnswerItem {
  questionId: number;
  selectedOptionLabel?: string | null;
  essayAnswer?: string | null;
  isFlagged?: boolean;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getSessionUser();
  if (!user || user.role !== 'student') {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { attemptId } = await context.params;
  const id = Number(attemptId);

  const attempt = await prisma.examAttempt.findUnique({
    where: { id },
    select: {
      id: true,
      examId: true,
      userId: true,
      status: true,
      endsAt: true,
      exam: { select: { questions: { select: { id: true } } } },
    },
  });

  if (!attempt || attempt.userId !== user.id) {
    return NextResponse.json({ error: 'Sesi tidak ditemukan' }, { status: 404 });
  }

  const validQuestionIds = new Set(attempt.exam.questions.map((q) => q.id));

  if (attempt.status !== 'in_progress') {
    return NextResponse.json(
      { error: 'Sesi tidak dalam status aktif', status: attempt.status },
      { status: 409 }
    );
  }

  // Toleransi grace period 5 detik sesuai PRD Pipeline 2
  const now = new Date();
  if (now.getTime() > attempt.endsAt.getTime() + 5_000) {
    return NextResponse.json({ error: 'Waktu pengerjaan telah berakhir' }, { status: 409 });
  }

  const body = await request.json();
  const items: SingleAnswerItem[] = Array.isArray(body?.items)
    ? body.items
    : [body as SingleAnswerItem];

  for (const item of items) {
    if (!item?.questionId) continue;
    const qId = Number(item.questionId);
    if (!validQuestionIds.has(qId)) continue;
    const updateData: Record<string, unknown> = { answeredAt: now };

    if (item.selectedOptionLabel !== undefined) {
      updateData.selectedOptionLabel = item.selectedOptionLabel
        ? String(item.selectedOptionLabel).toUpperCase().slice(0, 1)
        : null;
    }
    if (item.essayAnswer !== undefined) {
      updateData.essayAnswer = item.essayAnswer === null ? null : String(item.essayAnswer);
    }
    if (typeof item.isFlagged === 'boolean') {
      updateData.isFlagged = item.isFlagged;
    }

    await prisma.studentAnswer.upsert({
      where: {
        attemptId_questionId: {
          attemptId: attempt.id,
          questionId: qId,
        },
      },
      create: {
        attemptId: attempt.id,
        questionId: qId,
        selectedOptionLabel:
          item.selectedOptionLabel !== undefined && item.selectedOptionLabel
            ? String(item.selectedOptionLabel).toUpperCase().slice(0, 1)
            : null,
        essayAnswer: item.essayAnswer ?? null,
        isFlagged: Boolean(item.isFlagged),
        answeredAt: now,
      },
      update: updateData,
    });
  }

  return NextResponse.json({ ok: true, savedAt: now.toISOString() });
}
