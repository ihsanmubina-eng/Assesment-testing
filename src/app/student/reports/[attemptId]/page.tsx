import { notFound, redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { loadReportData } from '@/lib/report-loader';
import { StudentHeader } from '@/components/layout/StudentHeader';
import { ReportProfileClient } from '@/components/reports/ReportProfileClient';

export const dynamic = 'force-dynamic';

export default async function StudentReportPage(context: {
  params: Promise<{ attemptId: string }>;
  searchParams: Promise<{ submitted?: string }>;
}) {
  const sessionUser = await requireRole(['student']);
  const { attemptId } = await context.params;
  const { submitted } = await context.searchParams;
  const data = await loadReportData(Number(attemptId));

  if (!data || data.attempt.userId !== sessionUser.id) {
    notFound();
  }

  // Tahan rapor jika Essay belum selesai dikoreksi dosen
  if (data.attempt.status !== 'graded') {
    redirect('/student/dashboard');
  }

  return (
    <div className="min-h-screen bg-light-surface">
      <StudentHeader user={sessionUser} classNameLabel={data.student.className} />
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <ReportProfileClient
          data={data}
          backHref="/student/dashboard"
          backLabel="Kembali ke Beranda"
          bannerMessage={
            submitted === 'graded'
              ? 'Ujian berhasil dikumpulkan dan dinilai otomatis. Berikut rapor kompetensi Anda.'
              : null
          }
          canRegenerateAi={false}
          reportSwitchPrefix="/student/reports"
        />
      </main>
    </div>
  );
}
