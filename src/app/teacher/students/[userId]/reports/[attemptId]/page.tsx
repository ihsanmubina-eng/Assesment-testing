import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { loadReportData } from '@/lib/report-loader';
import { getStaffShellCounts } from '@/lib/staff-shell-data';
import { StaffShell } from '@/components/layout/StaffShell';
import { ReportProfileClient } from '@/components/reports/ReportProfileClient';

export const dynamic = 'force-dynamic';

export default async function TeacherStudentReportPage(context: {
  params: Promise<{ userId: string; attemptId: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const sessionUser = await requireRole(['admin', 'teacher']);
  const { userId, attemptId } = await context.params;
  const { from } = await context.searchParams;

  const [data, shellCounts] = await Promise.all([
    loadReportData(Number(attemptId), true),
    getStaffShellCounts(),
  ]);

  if (!data || data.student.id !== Number(userId)) {
    notFound();
  }

  const fromGrading = from === 'grading';
  const fromMonitor = from === 'monitor';

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={shellCounts.pendingGradingCount}
      lockedCount={shellCounts.lockedCount}
      activeMonitorExamId={shellCounts.activeMonitorExamId}
      title={`Rapor Individu · ${data.student.name}`}
      subtitle={`NIM ${data.student.identityNumber} · Kelas ${data.student.className}`}
    >
      <ReportProfileClient
        data={data}
        backHref={
          fromGrading
            ? '/teacher/grading'
            : fromMonitor
            ? `/teacher/exams/${data.exam.id}/monitor`
            : '/dashboard'
        }
        backLabel={
          fromGrading
            ? 'Kembali ke Antrean Koreksi'
            : fromMonitor
            ? 'Kembali ke Monitoring Live'
            : 'Kembali ke Beranda & Analitik'
        }
        secondaryBackHref={fromGrading || fromMonitor ? '/dashboard' : undefined}
        secondaryBackLabel={
          fromGrading || fromMonitor ? 'Ke Beranda & Analitik' : undefined
        }
        bannerMessage={
          fromGrading
            ? 'Nilai akhir berhasil difinalisasi dan rapor telah dirilis ke mahasiswa.'
            : null
        }
        canRegenerateAi={true}
        reportSwitchPrefix={`/teacher/students/${data.student.id}/reports`}
      />
    </StaffShell>
  );
}
