import { notFound, redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { syncExamAndAttemptLifecycles } from '@/lib/exam-engine';
import { WaitingRoomClient } from './WaitingRoomClient';

export const dynamic = 'force-dynamic';

export default async function ExamWaitingRoomPage(context: {
  params: Promise<{ examId: string }>;
}) {
  const sessionUser = await requireRole(['student']);
  const { examId } = await context.params;
  const eId = Number(examId);

  await syncExamAndAttemptLifecycles(eId);

  const dbUser = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    include: { academicClass: true },
  });

  const exam = await prisma.exam.findUnique({
    where: { id: eId },
    include: {
      questions: { select: { id: true, type: true } },
      targetClasses: true,
      attempts: { where: { userId: sessionUser.id } },
    },
  });

  if (!exam || !dbUser) {
    notFound();
  }

  const existing = exam.attempts[0];
  if (existing) {
    if (existing.status === 'in_progress' || existing.status === 'locked') {
      redirect(`/student/attempts/${existing.id}`);
    }
    if (existing.status === 'graded') {
      redirect(`/student/reports/${existing.id}`);
    }
    redirect('/student/dashboard');
  }

  const pgCount = exam.questions.filter((q) => q.type === 'pg').length;
  const essayCount = exam.questions.filter((q) => q.type === 'essay').length;

  return (
    <WaitingRoomClient
      exam={{
        id: exam.id,
        title: exam.title,
        description: exam.description,
        durationMinutes: exam.durationMinutes,
        passingGrade: exam.passingGrade,
        maxViolations: exam.maxViolations,
        violationAction: exam.violationAction,
        totalQuestions: exam.questions.length,
        pgCount,
        essayCount,
      }}
      student={{
        name: dbUser.name,
        identityNumber: dbUser.identityNumber,
        className: dbUser.academicClass?.name ?? 'Umum',
      }}
    />
  );
}
