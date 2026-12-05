import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { finalizeAttemptScore } from '@/lib/exam-engine';

export async function POST(
  _request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { attemptId } = await context.params;
  const aId = Number(attemptId);

  const attempt = await prisma.examAttempt.findUnique({
    where: { id: aId },
    include: {
      exam: { include: { questions: true } },
      answers: true,
    },
  });

  if (!attempt) {
    return NextResponse.json({ error: 'Data pengerjaan tidak ditemukan' }, { status: 404 });
  }

  const essayQuestions = attempt.exam.questions.filter((q) => q.type === 'essay');
  const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));

  const ungraded = essayQuestions.filter((eq) => {
    const ans = answerMap.get(eq.id);
    return ans?.earnedScore === null || ans?.earnedScore === undefined;
  });

  if (ungraded.length > 0) {
    return NextResponse.json(
      { error: `Masih terdapat ${ungraded.length} soal Essay yang belum diberi nilai` },
      { status: 400 }
    );
  }

  const finalized = await finalizeAttemptScore(aId, user.id);
  return NextResponse.json({ ok: true, attempt: finalized });
}
