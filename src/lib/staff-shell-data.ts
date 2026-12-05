import { prisma } from '@/lib/prisma';

export interface StaffShellCounts {
  pendingGradingCount: number;
  lockedCount: number;
  activeMonitorExamId: number | null;
}

export async function getStaffShellCounts(
  preferredExamId?: number | null
): Promise<StaffShellCounts> {
  const [pendingGradingCount, lockedCount, lockedExam, ongoingExam, latestExam] =
    await Promise.all([
      prisma.examAttempt.count({ where: { status: 'waiting_grading' } }),
      prisma.examAttempt.count({ where: { status: 'locked' } }),
      prisma.examAttempt.findFirst({
        where: { status: 'locked' },
        select: { examId: true },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.exam.findFirst({
        where: { status: 'ongoing' },
        select: { id: true },
        orderBy: { startAt: 'desc' },
      }),
      prisma.exam.findFirst({
        select: { id: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

  return {
    pendingGradingCount,
    lockedCount,
    activeMonitorExamId:
      preferredExamId ??
      lockedExam?.examId ??
      ongoingExam?.id ??
      latestExam?.id ??
      null,
  };
}
