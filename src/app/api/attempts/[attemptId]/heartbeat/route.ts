import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { computeRemainingSeconds } from '@/lib/formulas';
import { submitAttempt } from '@/lib/exam-engine';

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
  const body = await request.json().catch(() => ({}));
  const clientToken = body?.deviceSessionToken ? String(body.deviceSessionToken) : null;

  const attempt = await prisma.examAttempt.findUnique({
    where: { id },
    include: { exam: true },
  });

  if (!attempt || attempt.userId !== user.id) {
    return NextResponse.json({ error: 'Sesi tidak ditemukan' }, { status: 404 });
  }

  if (
    clientToken &&
    attempt.deviceSessionToken &&
    clientToken !== attempt.deviceSessionToken
  ) {
    return NextResponse.json({
      status: 'session_replaced',
      remainingSeconds: computeRemainingSeconds(attempt.endsAt),
      violationCount: attempt.violationCount,
      maxViolations: attempt.maxViolationsOverride ?? attempt.exam.maxViolations,
    });
  }

  const now = new Date();
  const remainingSeconds = computeRemainingSeconds(attempt.endsAt, now);

  if (
    remainingSeconds <= 0 &&
    (attempt.status === 'in_progress' || attempt.status === 'locked')
  ) {
    const submitted = await submitAttempt(attempt.id, true);
    return NextResponse.json({
      status: submitted?.status ?? 'graded',
      remainingSeconds: 0,
      violationCount: attempt.violationCount,
      maxViolations: attempt.maxViolationsOverride ?? attempt.exam.maxViolations,
    });
  }

  await prisma.examAttempt.update({
    where: { id: attempt.id },
    data: { lastHeartbeatAt: now },
  });

  return NextResponse.json({
    status: attempt.status,
    remainingSeconds,
    violationCount: attempt.violationCount,
    maxViolations: attempt.maxViolationsOverride ?? attempt.exam.maxViolations,
    announcementText: attempt.exam.announcementText ?? null,
  });
}
