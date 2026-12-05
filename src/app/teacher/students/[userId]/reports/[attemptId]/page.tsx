import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { loadReportData } from '@/lib/report-loader';
import { StaffShell } from '@/components/layout/StaffShell';
import { ReportProfileClient } from '@/components/reports/ReportProfileClient';

export const dynamic = 'force-dynamic';

export default async function TeacherStudentReportPage(context: {
  params: Promise<{ userId: string; attemptId: string }>;
}) {
  const sessionUser = await requireRole(['admin', 'teacher']);
  const { userId, attemptId } = await context.params;

  const data = await loadReportData(Number(attemptId));
  if (!data || data.student.id !== Number(userId)) {
    notFound();
  }

  const [pendingGradingCount, ongoingExam] = await Promise.all([
    prisma.examAttempt.count({ where: { status: 'waiting_grading' } }),
    prisma.exam.findFirst({
      where: { status: 'ongoing' },
      select: { id: true },
    }),
  ]);

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={pendingGradingCount}
      activeMonitorExamId={ongoingExam?.id ?? null}
      title={`Rapor Individu · ${data.student.name}`}
      subtitle={`NIM ${data.student.identityNumber} · Kelas ${data.student.className}`}
    >
      <ReportProfileClient
        data={data}
        backHref="/dashboard"
        backLabel="Kembali ke Dashboard Analitik"
        canRegenerateAi={true}
        reportSwitchPrefix={`/teacher/students/${data.student.id}/reports`}
      />
    </StaffShell>
  );
}
