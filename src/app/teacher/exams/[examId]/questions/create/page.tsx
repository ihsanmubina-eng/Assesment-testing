import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getStaffShellCounts } from '@/lib/staff-shell-data';
import { StaffShell } from '@/components/layout/StaffShell';
import { QuestionEditorClient } from '@/components/exam/QuestionEditorClient';

export const dynamic = 'force-dynamic';

export default async function CreateQuestionPage(context: {
  params: Promise<{ examId: string }>;
}) {
  const sessionUser = await requireRole(['admin', 'teacher']);
  const { examId } = await context.params;
  const eId = Number(examId);

  const [exam, topics, shellCounts] = await Promise.all([
    prisma.exam.findUnique({ where: { id: eId } }),
    prisma.topic.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    getStaffShellCounts(eId),
  ]);

  if (!exam) notFound();

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={shellCounts.pendingGradingCount}
      lockedCount={shellCounts.lockedCount}
      activeMonitorExamId={shellCounts.activeMonitorExamId}
      title="Tambah Soal Manual"
      subtitle={`Paket: ${exam.title}`}
    >
      <QuestionEditorClient
        mode="create"
        examId={exam.id}
        examTitle={exam.title}
        topics={topics.map((t) => ({ id: t.id, code: t.code, name: t.name }))}
      />
    </StaffShell>
  );
}
