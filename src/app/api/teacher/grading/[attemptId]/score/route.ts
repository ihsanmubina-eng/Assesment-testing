import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { attemptId } = await context.params;
  const aId = Number(attemptId);
  const body = await request.json();
  const questionId = Number(body?.questionId ?? 0);
  const rawScore = Number(body?.earnedScore);
  const teacherNote = body?.teacherNote ? String(body.teacherNote).trim() : null;

  const [attempt, question] = await Promise.all([
    prisma.examAttempt.findUnique({
      where: { id: aId },
      select: { id: true, examId: true },
    }),
    prisma.question.findUnique({ where: { id: questionId } }),
  ]);

  if (!attempt) {
    return NextResponse.json({ error: 'Sesi pengerjaan tidak ditemukan' }, { status: 404 });
  }
  if (!question || question.type !== 'essay' || question.examId !== attempt.examId) {
    return NextResponse.json({ error: 'Soal essay tidak valid untuk sesi ini' }, { status: 400 });
  }

  if (!Number.isFinite(rawScore) || rawScore < 0 || rawScore > question.weight) {
    return NextResponse.json(
      { error: `Skor harus berada di rentang 0 sampai ${question.weight}` },
      { status: 400 }
    );
  }

  const saved = await prisma.studentAnswer.upsert({
    where: {
      attemptId_questionId: {
        attemptId: aId,
        questionId,
      },
    },
    create: {
      attemptId: aId,
      questionId,
      essayAnswer: '',
      earnedScore: rawScore,
      teacherNote,
      gradedById: user.id,
      gradedAt: new Date(),
    },
    update: {
      earnedScore: rawScore,
      teacherNote,
      gradedById: user.id,
      gradedAt: new Date(),
    },
  });

  return NextResponse.json({ ok: true, answer: saved });
}
