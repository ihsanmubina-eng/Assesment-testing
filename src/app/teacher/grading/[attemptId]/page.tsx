import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getStaffShellCounts } from '@/lib/staff-shell-data';
import { StaffShell } from '@/components/layout/StaffShell';
import { EssayGraderClient } from './EssayGraderClient';

export const dynamic = 'force-dynamic';

export default async function EssayGraderPage(context: {
  params: Promise<{ attemptId: string }>;
}) {
  const sessionUser = await requireRole(['admin', 'teacher']);
  const { attemptId } = await context.params;
  const id = Number(attemptId);

  const [attempt, shellCounts, nextPending] = await Promise.all([
    prisma.examAttempt.findUnique({
      where: { id },
      include: {
        user: { include: { academicClass: true } },
        exam: {
          include: {
            questions: {
              where: { type: 'essay' },
              include: { topic: true },
              orderBy: { orderNumber: 'asc' },
            },
          },
        },
        answers: true,
      },
    }),
    getStaffShellCounts(),
    prisma.examAttempt.findFirst({
      where: {
        status: 'waiting_grading',
        id: { not: id },
      },
      orderBy: { submittedAt: 'asc' },
      select: { id: true, user: { select: { name: true } } },
    }),
  ]);

  if (!attempt) notFound();

  const ansMap = new Map(attempt.answers.map((a) => [a.questionId, a]));

  const essayItems = attempt.exam.questions.map((q) => {
    const ans = ansMap.get(q.id);
    return {
      questionId: q.id,
      orderNumber: q.orderNumber,
      topicName: q.topic.name,
      weight: q.weight,
      questionText: q.questionText,
      imagePath: q.imagePath,
      essayRubric: q.essayRubric ?? 'Tidak ada rubrik khusus.',
      studentAnswerText: ans?.essayAnswer ?? '',
      earnedScore: ans?.earnedScore ?? null,
      teacherNote: ans?.teacherNote ?? '',
    };
  });

  const pgEarned = attempt.answers
    .filter((a) => !attempt.exam.questions.some((eq) => eq.id === a.questionId))
    .reduce((acc, a) => acc + (a.earnedScore ?? 0), 0);

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={shellCounts.pendingGradingCount}
      lockedCount={shellCounts.lockedCount}
      activeMonitorExamId={attempt.examId}
      title={`Ruang Koreksi Essay · ${attempt.user.name}`}
      subtitle={`NIM ${attempt.user.identityNumber} · ${attempt.exam.title}`}
    >
      <EssayGraderClient
        attemptId={attempt.id}
        userId={attempt.userId}
        status={attempt.status}
        pgEarned={pgEarned}
        maxPossibleScore={attempt.maxPossibleScore}
        passingGrade={attempt.exam.passingGrade}
        items={essayItems}
        nextPendingAttempt={
          nextPending
            ? { id: nextPending.id, studentName: nextPending.user.name }
            : null
        }
      />
    </StaffShell>
  );
}
