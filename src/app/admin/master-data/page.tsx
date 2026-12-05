import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { StaffShell } from '@/components/layout/StaffShell';
import { MasterDataClient } from './MasterDataClient';

export const dynamic = 'force-dynamic';

export default async function AdminMasterDataPage() {
  const sessionUser = await requireRole(['admin']);

  const [
    periods,
    departments,
    classes,
    topics,
    users,
    auditLogs,
    pendingGradingCount,
    ongoingExam,
  ] = await Promise.all([
    prisma.assessmentPeriod.findMany({
      include: { _count: { select: { exams: true } } },
      orderBy: { year: 'desc' },
    }),
    prisma.department.findMany({
      include: { _count: { select: { classes: true, users: true } } },
      orderBy: { code: 'asc' },
    }),
    prisma.academicClass.findMany({
      include: {
        department: true,
        _count: { select: { users: true } },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.topic.findMany({
      include: { _count: { select: { questions: true } } },
      orderBy: { code: 'asc' },
    }),
    prisma.user.findMany({
      include: { department: true, academicClass: true },
      orderBy: [{ role: 'asc' }, { identityNumber: 'asc' }],
    }),
    prisma.systemAuditLog.findMany({
      include: { user: { select: { name: true, identityNumber: true } } },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
    prisma.examAttempt.count({ where: { status: 'waiting_grading' } }),
    prisma.exam.findFirst({ where: { status: 'ongoing' }, select: { id: true } }),
  ]);

  return (
    <StaffShell
      user={sessionUser}
      pendingGradingCount={pendingGradingCount}
      activeMonitorExamId={ongoingExam?.id ?? null}
      title="Data Master & Tata Kelola Sistem"
      subtitle="Kelola periode tahunan, jurusan & kelas, template fallback topik MTK, akun RBAC, serta audit log"
    >
      <MasterDataClient
        periods={periods.map((p) => ({
          id: p.id,
          name: p.name,
          year: p.year,
          isActive: p.isActive,
          examsCount: p._count.exams,
        }))}
        departments={departments.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
          classesCount: d._count.classes,
          usersCount: d._count.users,
        }))}
        classes={classes.map((c) => ({
          id: c.id,
          departmentId: c.departmentId,
          departmentCode: c.department.code,
          name: c.name,
          cohortYear: c.cohortYear,
          usersCount: c._count.users,
        }))}
        topics={topics.map((t) => ({
          id: t.id,
          code: t.code,
          name: t.name,
          description: t.description ?? '',
          fallbackAdviceLow: t.fallbackAdviceLow ?? '',
          fallbackAdviceMid: t.fallbackAdviceMid ?? '',
          questionsCount: t._count.questions,
        }))}
        users={users.map((u) => ({
          id: u.id,
          identityNumber: u.identityNumber,
          name: u.name,
          email: u.email,
          role: u.role,
          departmentName: u.department?.code ?? '—',
          className: u.academicClass?.name ?? '—',
          isActive: u.isActive,
        }))}
        auditLogs={auditLogs.map((log) => ({
          id: log.id,
          actorName: log.user?.name ?? 'Sistem',
          action: log.action,
          subjectType: log.subjectType,
          subjectId: log.subjectId,
          createdAt: log.createdAt.toISOString(),
        }))}
      />
    </StaffShell>
  );
}
