import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { StaffShell } from '@/components/layout/StaffShell';
import { LiveMonitorClient } from './LiveMonitorClient';

export const dynamic = 'force-dynamic';

export default async function LiveMonitorPage(context: {
  params: Promise<{ examId: string }>;
}) {
  const sessionUser = await requireRole(['admin', 'teacher']);
  const { examId } = await context.params;
  const eId = Number(examId);

  const [exam, allExams, pendingGradingCount] = await Promise.all([
    prisma.exam.findUnique({ where: { id: eId } }),
    prisma.exam.findMany({
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, status: true },
    }),
    prisma.examAttempt.count({ where: { status: 'waiting_grading' } }),
  ]);

  if (!exam) notFound();

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={pendingGradingCount}
      activeMonitorExamId={exam.id}
      title="Console Monitoring Ujian Live"
      subtitle={`Pengawasan langsung progres, perangkat, log pelanggaran, dan pembukaan kunci sesi`}
    >
      <LiveMonitorClient examId={exam.id} allExams={allExams} />
    </StaffShell>
  );
}
