import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getStaffShellCounts } from '@/lib/staff-shell-data';
import { StaffShell } from '@/components/layout/StaffShell';
import { QuestionEditorClient } from '@/components/exam/QuestionEditorClient';

export const dynamic = 'force-dynamic';

export default async function EditQuestionPage(context: {
  params: Promise<{ questionId: string }>;
}) {
  const sessionUser = await requireRole(['admin', 'teacher']);
  const { questionId } = await context.params;

  const [question, topics, shellCounts] = await Promise.all([
    prisma.question.findUnique({
      where: { id: Number(questionId) },
      include: { exam: true, options: true },
    }),
    prisma.topic.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    getStaffShellCounts(),
  ]);

  if (!question) notFound();

  const optionMap: Record<string, string> = { A: '', B: '', C: '', D: '', E: '' };
  for (const opt of question.options) {
    optionMap[opt.label] = opt.optionText ?? '';
  }

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={shellCounts.pendingGradingCount}
      lockedCount={shellCounts.lockedCount}
      activeMonitorExamId={question.examId}
      title={`Edit Soal No. ${question.orderNumber}`}
      subtitle={`Paket: ${question.exam.title}`}
    >
      <QuestionEditorClient
        mode="edit"
        examId={question.examId}
        examTitle={question.exam.title}
        questionId={question.id}
        topics={topics.map((t) => ({ id: t.id, code: t.code, name: t.name }))}
        initialValues={{
          type: question.type as 'pg' | 'essay',
          topicId: question.topicId,
          weight: question.weight,
          questionText: question.questionText,
          imagePath: question.imagePath,
          correctOptionLabel: question.correctOptionLabel ?? 'A',
          essayRubric: question.essayRubric ?? '',
          options: optionMap,
        }}
      />
    </StaffShell>
  );
}
