import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { submitAttempt } from '@/lib/exam-engine';

export async function POST(
  _request: Request,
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
    select: { id: true, userId: true },
  });

  if (!attempt || attempt.userId !== user.id) {
    return NextResponse.json({ error: 'Sesi tidak ditemukan' }, { status: 404 });
  }

  const updated = await submitAttempt(attempt.id, false);
  const redirectUrl =
    updated?.status === 'graded'
      ? `/student/reports/${attempt.id}`
      : '/student/dashboard';

  return NextResponse.json({
    ok: true,
    status: updated?.status,
    redirectUrl,
  });
}
