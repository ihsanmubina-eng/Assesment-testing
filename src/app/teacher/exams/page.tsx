import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { syncExamAndAttemptLifecycles } from '@/lib/exam-engine';
import { StaffShell } from '@/components/layout/StaffShell';
import { ExamsManagerClient } from './ExamsManagerClient';

export const dynamic = 'force-dynamic';

export default async function TeacherExamsPage() {
  const sessionUser = await requireRole(['admin', 'teacher']);
  await syncExamAndAttemptLifecycles();

  const [periods, classes, exams, pendingGradingCount] = await Promise.all([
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
        _count: { select: { questions: true, attempts: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.examAttempt.count({ where: { status: 'waiting_grading' } }),
  ]);

  const ongoingExam = exams.find((e) => e.status === 'ongoing') ?? exams[0];

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={pendingGradingCount}
      activeMonitorExamId={ongoingExam?.id ?? null}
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
          periodYear: ex.period.year,
          creatorName: ex.creator.name,
          durationMinutes: ex.durationMinutes,
          passingGrade: ex.passingGrade,
          maxViolations: ex.maxViolations,
          violationAction: ex.violationAction,
          status: ex.status,
          questionsCount: ex._count.questions,
          attemptsCount: ex._count.attempts,
          targetClassNames: ex.targetClasses.map((tc) => tc.academicClass.name),
        }))}
      />
    </StaffShell>
  );
}
