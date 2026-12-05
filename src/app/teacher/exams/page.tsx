import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { syncExamAndAttemptLifecycles } from '@/lib/exam-engine';
import { getStaffShellCounts } from '@/lib/staff-shell-data';
import { StaffShell } from '@/components/layout/StaffShell';
import { ExamsManagerClient } from './ExamsManagerClient';

export const dynamic = 'force-dynamic';

export default async function TeacherExamsPage() {
  const sessionUser = await requireRole(['admin', 'teacher']);
  await syncExamAndAttemptLifecycles();

  const [periods, classes, exams, shellCounts] = await Promise.all([
    prisma.assessmentPeriod.findMany({ orderBy: { year: 'desc' } }),
    prisma.academicClass.findMany({
      include: { department: true },
      orderBy: { name: 'asc' },
    }),
    prisma.exam.findMany({
      include: {
        period: true,
        creator: { select: { name: true } },
        targetClasses: { include: { academicClass: true } },
        questions: { select: { type: true, weight: true } },
        _count: { select: { questions: true, attempts: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    getStaffShellCounts(),
  ]);

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={shellCounts.pendingGradingCount}
      lockedCount={shellCounts.lockedCount}
      activeMonitorExamId={shellCounts.activeMonitorExamId}
      title="Manajemen Paket Ujian"
      subtitle="Atur jadwal, kelas sasaran, KKM, batas pelanggaran CBT, dan bank soal"
    >
      <ExamsManagerClient
        periods={periods.map((p) => ({
          id: p.id,
          name: p.name,
          year: p.year,
          isActive: p.isActive,
        }))}
        classes={classes.map((c) => ({
          id: c.id,
          name: c.name,
          departmentCode: c.department.code,
        }))}
        exams={exams.map((ex) => ({
          id: ex.id,
          title: ex.title,
          description: ex.description,
          periodId: ex.periodId,
          periodYear: ex.period.year,
          creatorName: ex.creator.name,
          durationMinutes: ex.durationMinutes,
          passingGrade: ex.passingGrade,
          maxViolations: ex.maxViolations,
          violationAction: ex.violationAction,
          randomizeQuestions: ex.randomizeQuestions,
          randomizeOptions: ex.randomizeOptions,
          showReviewAfterGraded: ex.showReviewAfterGraded,
          status: ex.status,
          questionsCount: ex._count.questions,
          pgCount: ex.questions.filter((q) => q.type === 'pg').length,
          essayCount: ex.questions.filter((q) => q.type === 'essay').length,
          totalWeight: ex.questions.reduce((acc, q) => acc + q.weight, 0),
          attemptsCount: ex._count.attempts,
          targetClassIds: ex.targetClasses.map((tc) => tc.academicClassId),
          targetClassNames: ex.targetClasses.map((tc) => tc.academicClass.name),
        }))}
      />
    </StaffShell>
  );
}
