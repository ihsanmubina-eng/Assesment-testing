import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getStaffShellCounts } from '@/lib/staff-shell-data';
import { StaffShell } from '@/components/layout/StaffShell';
import { QuestionBankClient } from './QuestionBankClient';

export const dynamic = 'force-dynamic';

export default async function QuestionBankPage(context: {
  params: Promise<{ examId: string }>;
}) {
  const sessionUser = await requireRole(['admin', 'teacher']);
  const { examId } = await context.params;
  const id = Number(examId);

  const [exam, topics, shellCounts, gradedAnswers] = await Promise.all([
    prisma.exam.findUnique({
      where: { id },
      include: {
        period: true,
        targetClasses: { include: { academicClass: true } },
        questions: {
          orderBy: { orderNumber: 'asc' },
          include: {
            topic: true,
            options: { orderBy: { label: 'asc' } },
          },
        },
        importBatches: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    }),
    prisma.topic.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    getStaffShellCounts(id),
    prisma.studentAnswer.findMany({
      where: {
        attempt: { examId: id, status: 'graded' },
      },
      select: { questionId: true, earnedScore: true },
    }),
  ]);

  if (!exam) {
    notFound();
  }

  // Analitik Butir Soal (Item Analysis) per questionId
  const answerAgg = new Map<number, { sum: number; count: number }>();
  for (const a of gradedAnswers) {
    const cur = answerAgg.get(a.questionId) ?? { sum: 0, count: 0 };
    cur.sum += a.earnedScore ?? 0;
    cur.count += 1;
    answerAgg.set(a.questionId, cur);
  }

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={shellCounts.pendingGradingCount}
      lockedCount={shellCounts.lockedCount}
      activeMonitorExamId={shellCounts.activeMonitorExamId}
      title={`Bank Soal · ${exam.title}`}
      subtitle={`Periode ${exam.period.year} · Durasi ${exam.durationMinutes} menit · KKM ${exam.passingGrade}`}
    >
      <QuestionBankClient
        exam={{
          id: exam.id,
          title: exam.title,
          status: exam.status,
          durationMinutes: exam.durationMinutes,
          passingGrade: exam.passingGrade,
          targetClassNames: exam.targetClasses.map((tc) => tc.academicClass.name),
        }}
        topics={topics.map((t) => ({ id: t.id, code: t.code, name: t.name }))}
        questions={exam.questions.map((q) => {
          const stat = answerAgg.get(q.id);
          const avgPct =
            stat && stat.count > 0 && q.weight > 0
              ? Math.round((stat.sum / (stat.count * q.weight)) * 1000) / 10
              : null;
          return {
            id: q.id,
            orderNumber: q.orderNumber,
            type: q.type as 'pg' | 'essay',
            topicCode: q.topic.code,
            topicName: q.topic.name,
            weight: q.weight,
            questionText: q.questionText,
            imagePath: q.imagePath,
            correctOptionLabel: q.correctOptionLabel,
            essayRubric: q.essayRubric,
            gradedCount: stat?.count ?? 0,
            avgPct,
            options: q.options.map((o) => ({
              label: o.label,
              optionText: o.optionText ?? '',
            })),
          };
        })}
        batches={exam.importBatches.map((b) => ({
          id: b.id,
          excelFilename: b.excelFilename,
          zipFilename: b.zipFilename,
          totalRows: b.totalRows,
          successRows: b.successRows,
          failedRows: b.failedRows,
          createdAt: b.createdAt.toISOString(),
        }))}
      />
    </StaffShell>
  );
}
