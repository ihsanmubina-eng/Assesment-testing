import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { syncExamAndAttemptLifecycles } from '@/lib/exam-engine';
import { computeRemainingSeconds } from '@/lib/formulas';

export async function GET(
  _request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { examId } = await context.params;
  const eId = Number(examId);

  await syncExamAndAttemptLifecycles(eId);

  const exam = await prisma.exam.findUnique({
    where: { id: eId },
    include: {
      _count: { select: { questions: true } },
      attempts: {
        orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
        include: {
          user: { include: { academicClass: true } },
          unlockedBy: { select: { name: true } },
          violations: { orderBy: { occurredAt: 'desc' } },
          answers: {
            select: { selectedOptionLabel: true, essayAnswer: true },
          },
        },
      },
    },
  });

  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan' }, { status: 404 });
  }

  const totalQuestions = exam._count.questions;
  const now = new Date();

  const STATUS_PRIORITY: Record<string, number> = {
    locked: 0,
    in_progress: 1,
    waiting_grading: 2,
    graded: 3,
  };

  const participants = exam.attempts
    .map((att) => {
    const answeredCount = att.answers.filter(
      (a) =>
        Boolean(a.selectedOptionLabel) ||
        Boolean(a.essayAnswer && a.essayAnswer.trim().length > 0)
    ).length;

    const remainingSeconds =
      att.status === 'in_progress' || att.status === 'locked'
        ? computeRemainingSeconds(att.endsAt, now)
        : 0;

    return {
      attemptId: att.id,
      userId: att.userId,
      identityNumber: att.user.identityNumber,
      name: att.user.name,
      className: att.user.academicClass?.name ?? '—',
      status: att.status,
      answeredCount,
      totalQuestions,
      remainingSeconds,
      violationCount: att.violationCount,
      effectiveMaxViolations: att.maxViolationsOverride ?? exam.maxViolations,
      deviceInfo: att.deviceInfo,
      lastHeartbeatAt: att.lastHeartbeatAt,
      unlockReason: att.unlockReason,
      unlockedByName: att.unlockedBy?.name ?? null,
      violations: att.violations,
    };
  })
    .sort(
      (a, b) =>
        (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9)
    );

  const kpi = {
    inProgress: participants.filter((p) => p.status === 'in_progress').length,
    locked: participants.filter((p) => p.status === 'locked').length,
    submitted: participants.filter(
      (p) => p.status === 'waiting_grading' || p.status === 'graded'
    ).length,
    totalViolations: participants.reduce((acc, p) => acc + p.violationCount, 0),
  };

  return NextResponse.json({
    exam: {
      id: exam.id,
      title: exam.title,
      status: exam.status,
      maxViolations: exam.maxViolations,
      violationAction: exam.violationAction,
      announcementText: exam.announcementText ?? null,
    },
    kpi,
    participants,
    serverTime: now.toISOString(),
  });
}
