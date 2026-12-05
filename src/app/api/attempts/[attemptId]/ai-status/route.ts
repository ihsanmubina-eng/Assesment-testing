import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { generateOrGetAiFeedback } from '@/lib/ai-feedback';

export async function GET(
  _request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Belum masuk' }, { status: 401 });
  }

  const { attemptId } = await context.params;
  const id = Number(attemptId);

  const attempt = await prisma.examAttempt.findUnique({
    where: { id },
    select: { id: true, userId: true, status: true },
  });

  if (!attempt) {
    return NextResponse.json({ error: 'Rapor tidak ditemukan' }, { status: 404 });
  }

  if (user.role === 'student' && attempt.userId !== user.id) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  if (attempt.status !== 'graded') {
    return NextResponse.json({ status: 'waiting_grading', feedback: null });
  }

  const feedback = await generateOrGetAiFeedback(attempt.id, false);
  return NextResponse.json({ status: feedback?.status ?? 'completed', feedback });
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Hanya Guru atau Admin yang dapat memuat ulang saran AI' }, { status: 403 });
  }

  const { attemptId } = await context.params;
  const feedback = await generateOrGetAiFeedback(Number(attemptId), true);
  return NextResponse.json({ status: feedback?.status ?? 'completed', feedback });
}
