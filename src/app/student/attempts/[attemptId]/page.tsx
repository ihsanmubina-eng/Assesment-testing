import { notFound, redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { syncExamAndAttemptLifecycles, type QuestionOrderPayload } from '@/lib/exam-engine';
import { computeRemainingSeconds } from '@/lib/formulas';
import { ExamRoomClient } from './ExamRoomClient';

export const dynamic = 'force-dynamic';

export default async function ExamRoomPage(context: {
  params: Promise<{ attemptId: string }>;
}) {
  const sessionUser = await requireRole(['student']);
  const { attemptId } = await context.params;
  const id = Number(attemptId);

  const attemptCheck = await prisma.examAttempt.findUnique({
    where: { id },
    select: { id: true, examId: true, userId: true },
  });

  if (!attemptCheck || attemptCheck.userId !== sessionUser.id) {
    notFound();
  }

  await syncExamAndAttemptLifecycles(attemptCheck.examId);

  const attempt = await prisma.examAttempt.findUnique({
    where: { id },
    include: {
      exam: {
        include: {
          questions: {
            include: {
              topic: true,
              options: { orderBy: { label: 'asc' } },
            },
            orderBy: { orderNumber: 'asc' },
          },
        },
      },
      answers: true,
    },
  });

  if (!attempt) {
    notFound();
  }

  if (attempt.status === 'graded') {
    redirect(`/student/reports/${attempt.id}`);
  }
  if (attempt.status === 'waiting_grading') {
    redirect('/student/dashboard');
  }

  const orderPayload = (attempt.questionOrder ?? null) as QuestionOrderPayload | null;
  const questionById = new Map(attempt.exam.questions.map((q) => [q.id, q]));

  const orderedQuestions = (
    orderPayload?.questions?.length
      ? orderPayload.questions
          .map((qId) => questionById.get(qId))
          .filter((q): q is NonNullable<typeof q> => Boolean(q))
      : attempt.exam.questions
  ).map((q) => {
    const customOptionOrder = orderPayload?.options?.[String(q.id)];
    const orderedOptions =
      customOptionOrder && customOptionOrder.length > 0
        ? customOptionOrder
            .map((lbl) => q.options.find((o) => o.label === lbl))
            .filter((o): o is NonNullable<typeof o> => Boolean(o))
        : q.options;

    return {
      id: q.id,
      type: q.type as 'pg' | 'essay',
      topicName: q.topic.name,
      weight: q.weight,
      questionText: q.questionText,
      imagePath: q.imagePath,
      options: orderedOptions.map((o) => ({
        label: o.label,
        optionText: o.optionText ?? '',
        imagePath: o.imagePath,
      })),
    };
  });

  const initialAnswers: Record<
    number,
    {
      selectedOptionLabel: string | null;
      essayAnswer: string;
      isFlagged: boolean;
    }
  > = {};

  for (const ans of attempt.answers) {
    initialAnswers[ans.questionId] = {
      selectedOptionLabel: ans.selectedOptionLabel,
      essayAnswer: ans.essayAnswer ?? '',
      isFlagged: ans.isFlagged,
    };
  }

  const remainingSeconds = computeRemainingSeconds(attempt.endsAt);

  return (
    <ExamRoomClient
      attempt={{
        id: attempt.id,
        examTitle: attempt.exam.title,
        studentIdentityNumber: sessionUser.identityNumber,
        announcementText: attempt.exam.announcementText ?? null,
        status: attempt.status as 'in_progress' | 'locked',
        remainingSeconds,
        violationCount: attempt.violationCount,
        maxViolations: attempt.maxViolationsOverride ?? attempt.exam.maxViolations,
        violationAction: attempt.exam.violationAction,
      }}
      questions={orderedQuestions}
      initialAnswers={initialAnswers}
    />
  );
}
