import { prisma } from '@/lib/prisma';

export interface StaffShellCounts {
  pendingGradingCount: number;
  lockedCount: number;
  activeMonitorExamId: number | null;
}

export async function getStaffShellCounts(
  preferredExamId?: number | null
): Promise<StaffShellCounts> {
  const [flaggedAttempts, recentExams] = await Promise.all([
    prisma.examAttempt.findMany({
      where: { status: { in: ['waiting_grading', 'locked'] } },
      select: { status: true, examId: true },
      orderBy: { updatedAt: 'desc' },
    }),
    preferredExamId
      ? Promise.resolve([])
      : prisma.exam.findMany({
          select: { id: true, status: true },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
  ]);

  let pendingGradingCount = 0;
  let lockedCount = 0;
  let lockedExamId: number | null = null;

  for (const a of flaggedAttempts) {
    if (a.status === 'waiting_grading') pendingGradingCount += 1;
    if (a.status === 'locked') {
      lockedCount += 1;
      if (lockedExamId === null) lockedExamId = a.examId;
    }
  }

  const fallbackExam =
    recentExams.find((e) => e.status === 'ongoing') ?? recentExams[0] ?? null;

  return {
    pendingGradingCount,
    lockedCount,
    activeMonitorExamId:
      preferredExamId ?? lockedExamId ?? fallbackExam?.id ?? null,
  };
}
