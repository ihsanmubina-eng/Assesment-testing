import crypto from 'node:crypto';
import { prisma } from '@/lib/prisma';
import {
  computeAttemptScoring,
  computeRemainingSeconds,
  computeServerEndsAt,
  shuffleArray,
} from '@/lib/formulas';
import { generateOrGetAiFeedback } from '@/lib/ai-feedback';

export interface QuestionOrderPayload {
  questions: number[];
  options: Record<string, string[]>;
}

// shortcut: in-memory per-instance throttle (15s global, 5s per examId) to prevent 60-user row-lock storms on exam start
let lastGlobalLifecycleSyncAt = 0;
const lastExamLifecycleSyncAt = new Map<number, number>();

/**
 * Lazy Expiration Check (Pengganti Cron/Scheduler untuk Vercel Serverless)
 * Dipanggil otomatis saat akses dashboard, ruang ujian, heartbeat, dan live monitor.
 */
export async function syncExamAndAttemptLifecycles(examId?: number) {
  const nowMs = Date.now();
  if (!examId) {
    if (nowMs - lastGlobalLifecycleSyncAt < 15_000) return;
    lastGlobalLifecycleSyncAt = nowMs;
  } else {
    const prev = lastExamLifecycleSyncAt.get(examId) ?? 0;
    if (nowMs - prev < 5_000) return;
    lastExamLifecycleSyncAt.set(examId, nowMs);
  }

  const now = new Date(nowMs);

  await Promise.all([
    prisma.exam.updateMany({
      where: {
        ...(examId ? { id: examId } : {}),
        status: 'published',
        startAt: { lte: now },
        endAt: { gt: now },
      },
      data: { status: 'ongoing' },
    }),
    prisma.exam.updateMany({
      where: {
        ...(examId ? { id: examId } : {}),
        status: { in: ['published', 'ongoing'] },
        endAt: { lte: now },
      },
      data: { status: 'closed' },
    }),
  ]);

  // Grace period 10 detik untuk latensi jaringan
  const graceCutoff = new Date(nowMs - 10_000);
  const expiredAttempts = await prisma.examAttempt.findMany({
    where: {
      ...(examId ? { examId } : {}),
      status: { in: ['in_progress', 'locked'] },
      OR: [
        { endsAt: { lte: graceCutoff } },
        { exam: { status: 'closed' } },
      ],
    },
    select: { id: true },
  });

  for (const expired of expiredAttempts) {
    await submitAttempt(expired.id, true);
  }
}

export async function startOrResumeAttempt(
  examId: number,
  userId: number,
  deviceInfo?: Record<string, unknown>
) {
  await syncExamAndAttemptLifecycles(examId);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, academicClassId: true },
  });
  if (!user || user.role !== 'student') {
    throw new Error('Hanya akun mahasiswa yang dapat memulai ujian');
  }

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: {
      targetClasses: true,
      questions: {
        orderBy: { orderNumber: 'asc' },
        include: { options: { orderBy: { label: 'asc' } } },
      },
    },
  });

  if (!exam) {
    throw new Error('Paket ujian tidak ditemukan');
  }

  const isTargetClass = exam.targetClasses.some(
    (tc) => tc.academicClassId === user.academicClassId
  );
  if (!isTargetClass) {
    throw new Error('Kelas Anda tidak terdaftar pada paket ujian ini');
  }

  if (exam.questions.length === 0) {
    throw new Error('Paket ujian belum memiliki soal');
  }

  const existing = await prisma.examAttempt.findUnique({
    where: { examId_userId: { examId, userId } },
  });

  const newDeviceToken = crypto.randomUUID();

  if (existing) {
    if (existing.status === 'waiting_grading' || existing.status === 'graded') {
      return { attempt: existing, deviceSessionToken: existing.deviceSessionToken };
    }
    const updated = await prisma.examAttempt.update({
      where: { id: existing.id },
      data: {
        deviceInfo: (deviceInfo ?? existing.deviceInfo ?? {}) as object,
        deviceSessionToken: newDeviceToken,
        lastHeartbeatAt: new Date(),
      },
    });
    return { attempt: updated, deviceSessionToken: newDeviceToken };
  }

  const now = new Date();
  if (exam.status !== 'ongoing' && !(exam.status === 'published' && exam.startAt <= now && exam.endAt > now)) {
    throw new Error('Sesi ujian belum dibuka atau sudah berakhir');
  }

  const baseQuestionIds = exam.questions.map((q) => q.id);
  const orderedIds = exam.randomizeQuestions
    ? shuffleArray(baseQuestionIds)
    : baseQuestionIds;

  const optionsMap: Record<string, string[]> = {};
  for (const q of exam.questions) {
    if (q.type === 'pg' && q.options.length > 0) {
      const labels = q.options.map((o) => o.label);
      optionsMap[String(q.id)] = exam.randomizeOptions ? shuffleArray(labels) : labels;
    }
  }

  const questionOrder: QuestionOrderPayload = {
    questions: orderedIds,
    options: optionsMap,
  };

  const endsAt = computeServerEndsAt(now, exam.durationMinutes, exam.endAt);
  const maxPossibleScore = exam.questions.reduce((acc, q) => acc + q.weight, 0);

  const created = await prisma.examAttempt.create({
    data: {
      examId,
      userId,
      questionOrder: questionOrder as unknown as object,
      startedAt: now,
      endsAt,
      status: 'in_progress',
      maxPossibleScore,
      lastHeartbeatAt: now,
      deviceInfo: (deviceInfo ?? {}) as object,
      deviceSessionToken: newDeviceToken,
    },
  });

  return { attempt: created, deviceSessionToken: newDeviceToken };
}

export async function finalizeAttemptScore(attemptId: number, actorUserId?: number) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      exam: { include: { questions: true } },
      answers: true,
    },
  });

  if (!attempt) {
    throw new Error('Data pengerjaan tidak ditemukan');
  }

  const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));

  const scoreInputs = attempt.exam.questions.map((q) => {
    const ans = answerMap.get(q.id);
    let earned = 0;
    if (q.type === 'pg') {
      earned =
        ans?.selectedOptionLabel &&
        q.correctOptionLabel &&
        ans.selectedOptionLabel.toUpperCase() === q.correctOptionLabel.toUpperCase()
          ? q.weight
          : 0;
    } else {
      earned = ans?.earnedScore ?? 0;
    }
    return {
      questionId: q.id,
      topicId: q.topicId,
      weight: q.weight,
      earnedScore: earned,
    };
  });

  const computed = computeAttemptScoring(scoreInputs, attempt.exam.passingGrade);

  await prisma.$transaction(async (tx) => {
    for (const ts of computed.topicScores) {
      await tx.attemptTopicScore.upsert({
        where: {
          attemptId_topicId: {
            attemptId: attempt.id,
            topicId: ts.topicId,
          },
        },
        create: {
          attemptId: attempt.id,
          topicId: ts.topicId,
          earnedScore: ts.earnedScore,
          maxScore: ts.maxScore,
          percentage: ts.percentage,
          proficiencyLevel: ts.proficiencyLevel,
        },
        update: {
          earnedScore: ts.earnedScore,
          maxScore: ts.maxScore,
          percentage: ts.percentage,
          proficiencyLevel: ts.proficiencyLevel,
        },
      });
    }

    await tx.examAttempt.update({
      where: { id: attempt.id },
      data: {
        status: 'graded',
        totalEarnedScore: computed.totalEarnedScore,
        maxPossibleScore: computed.maxPossibleScore,
        finalPercentage: computed.finalPercentage,
        isPassed: computed.isPassed,
      },
    });

    await tx.aiFeedback.upsert({
      where: { attemptId: attempt.id },
      create: {
        attemptId: attempt.id,
        status: 'pending',
        provider: 'rule_based_fallback',
      },
      update: {},
    });

    if (actorUserId) {
      await tx.systemAuditLog.create({
        data: {
          userId: actorUserId,
          action: 'finalize_grading',
          subjectType: 'ExamAttempt',
          subjectId: attempt.id,
          details: {
            finalPercentage: computed.finalPercentage,
            isPassed: computed.isPassed,
          } as object,
        },
      });
    }
  });

  await generateOrGetAiFeedback(attempt.id, false);

  return prisma.examAttempt.findUnique({ where: { id: attempt.id } });
}

export async function submitAttempt(attemptId: number, isForced = false) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      exam: { include: { questions: true } },
      answers: true,
    },
  });

  if (!attempt) {
    throw new Error('Attempt tidak ditemukan');
  }

  if (attempt.status === 'waiting_grading' || attempt.status === 'graded') {
    return attempt;
  }

  const now = new Date();
  const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const hasEssay = attempt.exam.questions.some((q) => q.type === 'essay');

  let pgEarned = 0;
  const maxPossibleScore = attempt.exam.questions.reduce((acc, q) => acc + q.weight, 0);

  await prisma.$transaction(async (tx) => {
    for (const q of attempt.exam.questions) {
      const existingAns = answerMap.get(q.id);
      if (q.type === 'pg') {
        const isCorrect = Boolean(
          existingAns?.selectedOptionLabel &&
            q.correctOptionLabel &&
            existingAns.selectedOptionLabel.toUpperCase() ===
              q.correctOptionLabel.toUpperCase()
        );
        const earned = isCorrect ? q.weight : 0;
        pgEarned += earned;

        if (existingAns) {
          await tx.studentAnswer.update({
            where: { id: existingAns.id },
            data: { isCorrect, earnedScore: earned },
          });
        } else {
          await tx.studentAnswer.create({
            data: {
              attemptId: attempt.id,
              questionId: q.id,
              isCorrect: false,
              earnedScore: 0,
            },
          });
        }
      } else if (!existingAns) {
        await tx.studentAnswer.create({
          data: {
            attemptId: attempt.id,
            questionId: q.id,
            essayAnswer: '',
            earnedScore: isForced ? null : null,
          },
        });
      }
    }

    await tx.examAttempt.update({
      where: { id: attempt.id },
      data: {
        submittedAt: now,
        totalEarnedScore: pgEarned,
        maxPossibleScore,
        status: hasEssay ? 'waiting_grading' : 'waiting_grading',
      },
    });
  });

  if (!hasEssay) {
    return finalizeAttemptScore(attempt.id);
  }

  return prisma.examAttempt.findUnique({ where: { id: attempt.id } });
}

export async function recordAttemptViolation(
  attemptId: number,
  violationType: string,
  metadata?: Record<string, unknown>
) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: { exam: true },
  });

  if (!attempt) {
    throw new Error('Sesi ujian tidak ditemukan');
  }

  const now = new Date();
  if (computeRemainingSeconds(attempt.endsAt, now) <= 0) {
    const submitted = await submitAttempt(attempt.id, true);
    return {
      action: 'expired' as const,
      strike: attempt.violationCount,
      max: attempt.maxViolationsOverride ?? attempt.exam.maxViolations,
      status: submitted?.status ?? 'graded',
    };
  }

  if (attempt.status !== 'in_progress') {
    return {
      action: attempt.status === 'locked' ? ('lock' as const) : ('submitted' as const),
      strike: attempt.violationCount,
      max: attempt.maxViolationsOverride ?? attempt.exam.maxViolations,
      status: attempt.status,
    };
  }

  const effectiveMax = attempt.maxViolationsOverride ?? attempt.exam.maxViolations;
  const nextStrike = attempt.violationCount + 1;

  await prisma.$transaction([
    prisma.violationLog.create({
      data: {
        attemptId: attempt.id,
        violationType,
        strikeNumber: nextStrike,
        metadata: (metadata ?? {}) as object,
        occurredAt: now,
      },
    }),
    prisma.examAttempt.update({
      where: { id: attempt.id },
      data: {
        violationCount: nextStrike,
        ...(nextStrike >= effectiveMax && attempt.exam.violationAction === 'lock'
          ? { status: 'locked' }
          : {}),
      },
    }),
  ]);

  if (nextStrike >= effectiveMax) {
    if (attempt.exam.violationAction === 'force_submit') {
      const submitted = await submitAttempt(attempt.id, true);
      return {
        action: 'force_submit' as const,
        strike: nextStrike,
        max: effectiveMax,
        status: submitted?.status ?? 'graded',
      };
    }
    return {
      action: 'lock' as const,
      strike: nextStrike,
      max: effectiveMax,
      status: 'locked',
    };
  }

  return {
    action: 'warn' as const,
    strike: nextStrike,
    max: effectiveMax,
    status: 'in_progress',
  };
}
