import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { syncExamAndAttemptLifecycles } from '@/lib/exam-engine';
import { round2 } from '@/lib/formulas';
import { StaffShell } from '@/components/layout/StaffShell';
import { AnalyticsDashboardClient } from './AnalyticsDashboardClient';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const sessionUser = await requireRole(['admin', 'teacher']);
  await syncExamAndAttemptLifecycles();

  const [
    periods,
    departments,
    classes,
    topics,
    exams,
    attempts,
    totalUsers,
  ] = await Promise.all([
    prisma.assessmentPeriod.findMany({ orderBy: { year: 'desc' } }),
    prisma.department.findMany({ orderBy: { code: 'asc' } }),
    prisma.academicClass.findMany({
      include: { department: true },
      orderBy: { name: 'asc' },
    }),
    prisma.topic.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
    }),
    prisma.exam.findMany({
      include: { period: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.examAttempt.findMany({
      include: {
        user: { include: { department: true, academicClass: true } },
        exam: { include: { period: true } },
        topicScores: { include: { topic: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.user.count(),
  ]);

  const activePeriod = periods.find((p) => p.isActive) ?? periods[0];
  const lockedAttempt = attempts.find((a) => a.status === 'locked');
  const pendingGradingCount = attempts.filter(
    (a) => a.status === 'waiting_grading'
  ).length;
  const lockedCount = attempts.filter((a) => a.status === 'locked').length;
  const inProgressCount = attempts.filter((a) => a.status === 'in_progress').length;
  const ongoingExam = exams.find((e) => e.status === 'ongoing') ?? exams[0];
  const ongoingExamsCount = exams.filter((e) => e.status === 'ongoing').length;
  const activeMonitorExamId = lockedAttempt?.examId ?? ongoingExam?.id ?? null;

  const serializedAttempts = attempts.map((a) => {
    const weakTopics = [...a.topicScores]
      .filter((ts) => ts.percentage < 60)
      .sort((x, y) => x.percentage - y.percentage)
      .map((ts) => ({
        topicId: ts.topicId,
        code: ts.topic.code,
        name: ts.topic.name,
        percentage: round2(ts.percentage),
      }));

    return {
      id: a.id,
      userId: a.userId,
      studentName: a.user.name,
      identityNumber: a.user.identityNumber,
      departmentId: a.user.departmentId,
      departmentName: a.user.department?.name ?? '—',
      classId: a.user.academicClassId,
      className: a.user.academicClass?.name ?? '—',
      examId: a.examId,
      examTitle: a.exam.title,
      periodId: a.exam.periodId,
      periodYear: a.exam.period.year,
      passingGrade: a.exam.passingGrade,
      status: a.status,
      finalPercentage: a.finalPercentage,
      isPassed: a.isPassed,
      violationCount: a.violationCount,
      weakTopics,
      topicScores: a.topicScores.map((ts) => ({
        topicId: ts.topicId,
        topicName: ts.topic.name,
        percentage: ts.percentage,
      })),
    };
  });

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={pendingGradingCount}
      lockedCount={lockedCount}
      activeMonitorExamId={activeMonitorExamId}
      title="Beranda & Analitik"
      subtitle={
        activePeriod
          ? `${activePeriod.name} · Ringkasan operasional ujian dan capaian kompetensi`
          : 'Ringkasan operasional ujian dan capaian kompetensi Matematika'
      }
    >
      <AnalyticsDashboardClient
        userRole={sessionUser.role}
        defaultPeriodId={activePeriod?.id ?? 0}
        operationalSummary={{
          lockedCount,
          lockedExamId: activeMonitorExamId,
          lockedStudentName: lockedAttempt?.user.name ?? null,
          pendingGradingCount,
          inProgressCount,
          ongoingExamsCount,
          totalExamsCount: exams.length,
          totalUsersCount: totalUsers,
          activeMonitorExamId,
        }}
        periods={periods.map((p) => ({
          id: p.id,
          name: p.name,
          year: p.year,
          isActive: p.isActive,
        }))}
        departments={departments.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
        }))}
        classes={classes.map((c) => ({
          id: c.id,
          departmentId: c.departmentId,
          name: c.name,
        }))}
        topics={topics.map((t) => ({
          id: t.id,
          code: t.code,
          name: t.name,
        }))}
        exams={exams.map((e) => ({
          id: e.id,
          periodId: e.periodId,
          title: e.title,
          status: e.status,
        }))}
        attempts={serializedAttempts}
      />
    </StaffShell>
  );
}
