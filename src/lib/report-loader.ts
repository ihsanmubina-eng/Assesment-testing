import { prisma } from '@/lib/prisma';
import { generateOrGetAiFeedback } from '@/lib/ai-feedback';
import { round2 } from '@/lib/formulas';

export async function loadReportData(attemptId: number, includeReview = false) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      user: { include: { department: true, academicClass: true } },
      exam: {
        include: {
          period: true,
          questions: {
            include: { topic: true },
            orderBy: { orderNumber: 'asc' },
          },
        },
      },
      answers: { include: { question: true } },
      topicScores: { include: { topic: true }, orderBy: { topicId: 'asc' } },
      aiFeedback: true,
    },
  });

  if (!attempt) return null;

  // Pastikan AI Feedback terisi secara idempoten jika sudah graded
  let aiFeedback = attempt.aiFeedback;
  if (attempt.status === 'graded' && (!aiFeedback || aiFeedback.status !== 'completed')) {
    aiFeedback = await generateOrGetAiFeedback(attempt.id, false);
  }

  // Hitung rata-rata angkatan/kelas per topik pada ujian yang sama untuk poligon pembanding Radar Chart
  const cohortTopicRows = await prisma.attemptTopicScore.findMany({
    where: {
      attempt: {
        examId: attempt.examId,
        status: 'graded',
      },
    },
  });

  const cohortSums = new Map<number, { sum: number; count: number }>();
  for (const row of cohortTopicRows) {
    const cur = cohortSums.get(row.topicId) ?? { sum: 0, count: 0 };
    cur.sum += row.percentage;
    cur.count += 1;
    cohortSums.set(row.topicId, cur);
  }

  const topicBreakdown = attempt.topicScores.map((ts) => {
    const agg = cohortSums.get(ts.topicId);
    const cohortAverage =
      agg && agg.count > 0 ? round2(agg.sum / agg.count) : ts.percentage;
    return {
      topicId: ts.topicId,
      code: ts.topic.code,
      name: ts.topic.name,
      percentage: ts.percentage,
      earnedScore: ts.earnedScore,
      maxScore: ts.maxScore,
      proficiencyLevel: ts.proficiencyLevel as 'kurang' | 'cukup' | 'baik',
      cohortAverage,
    };
  });

  // Ringkasan skor PG vs Essay
  let pgEarned = 0;
  let pgMax = 0;
  let essayEarned = 0;
  let essayMax = 0;
  const ansByQ = new Map(attempt.answers.map((a) => [a.questionId, a]));

  for (const q of attempt.exam.questions) {
    const ans = ansByQ.get(q.id);
    if (q.type === 'pg') {
      pgMax += q.weight;
      pgEarned += ans?.earnedScore ?? 0;
    } else {
      essayMax += q.weight;
      essayEarned += ans?.earnedScore ?? 0;
    }
  }

  // Tren Tahunan (Longitudinal Line Chart) lintas assessment_periods.year milik mahasiswa ini
  const allGradedByStudent = await prisma.examAttempt.findMany({
    where: {
      userId: attempt.userId,
      status: 'graded',
    },
    include: {
      exam: { include: { period: true } },
      topicScores: { include: { topic: true } },
    },
    orderBy: { exam: { period: { year: 'asc' } } },
  });

  // Ambil skor terbaik/terakhir per tahun periode
  const byYear = new Map<
    number,
    {
      year: number;
      examTitle: string;
      finalPercentage: number;
      topicPercentages: Record<string, number>;
    }
  >();

  for (const att of allGradedByStudent) {
    const y = att.exam.period.year;
    const topicMap: Record<string, number> = {};
    for (const ts of att.topicScores) {
      topicMap[ts.topic.code] = ts.percentage;
    }
    byYear.set(y, {
      year: y,
      examTitle: att.exam.title,
      finalPercentage: att.finalPercentage ?? 0,
      topicPercentages: topicMap,
    });
  }

  const yearlyTrend = Array.from(byYear.values()).sort((a, b) => a.year - b.year);

  // Delta capaian dibanding periode tahun sebelumnya (jika ada)
  const priorYearEntry = [...yearlyTrend]
    .filter((pt) => pt.year < attempt.exam.period.year)
    .pop();
  const yearDelta = priorYearEntry
    ? {
        prevYear: priorYearEntry.year,
        diff: round2((attempt.finalPercentage ?? 0) - priorYearEntry.finalPercentage),
      }
    : null;

  // Pembahasan per soal (hanya jika sudah graded & diizinkan paket ujian atau dilihat Dosen/Admin)
  const canExposeReview =
    attempt.status === 'graded' &&
    (includeReview || attempt.exam.showReviewAfterGraded);
  const answerReview = canExposeReview
    ? attempt.exam.questions.map((q) => {
        const ans = ansByQ.get(q.id);
        return {
          questionId: q.id,
          orderNumber: q.orderNumber,
          type: q.type as 'pg' | 'essay',
          topicName: q.topic.name,
          weight: q.weight,
          questionText: q.questionText,
          selectedOptionLabel: ans?.selectedOptionLabel ?? null,
          correctOptionLabel: q.correctOptionLabel ?? null,
          essayAnswer: ans?.essayAnswer ?? null,
          earnedScore: ans?.earnedScore ?? 0,
          isCorrect: ans?.isCorrect ?? null,
          teacherNote: ans?.teacherNote ?? null,
        };
      })
    : [];

  // Semua riwayat graded mahasiswa ini untuk switcher cepat antar periode
  const availableReports = allGradedByStudent.map((att) => ({
    attemptId: att.id,
    year: att.exam.period.year,
    title: att.exam.title,
    finalPercentage: att.finalPercentage ?? 0,
  }));

  return {
    attempt: {
      id: attempt.id,
      userId: attempt.userId,
      status: attempt.status,
      submittedAt: attempt.submittedAt?.toISOString() ?? null,
      finalPercentage: attempt.finalPercentage ?? 0,
      totalEarnedScore: attempt.totalEarnedScore,
      maxPossibleScore: attempt.maxPossibleScore,
      isPassed: Boolean(attempt.isPassed),
      violationCount: attempt.violationCount,
      pgEarned: round2(pgEarned),
      pgMax: round2(pgMax),
      essayEarned: round2(essayEarned),
      essayMax: round2(essayMax),
    },
    student: {
      id: attempt.user.id,
      name: attempt.user.name,
      identityNumber: attempt.user.identityNumber,
      departmentName: attempt.user.department?.name ?? '—',
      className: attempt.user.academicClass?.name ?? '—',
    },
    exam: {
      id: attempt.exam.id,
      title: attempt.exam.title,
      year: attempt.exam.period.year,
      periodName: attempt.exam.period.name,
      passingGrade: attempt.exam.passingGrade,
      showReviewAfterGraded: attempt.exam.showReviewAfterGraded,
    },
    yearDelta,
    answerReview,
    topicBreakdown,
    yearlyTrend,
    availableReports,
    aiFeedback: aiFeedback
      ? {
          status: aiFeedback.status,
          provider: aiFeedback.provider,
          summaryText: aiFeedback.summaryText ?? '',
          weakTopics: Array.isArray(aiFeedback.weakTopics)
            ? (aiFeedback.weakTopics as Array<{
                topic_id: number;
                name: string;
                percentage: number;
              }>)
            : [],
          recommendations: Array.isArray(aiFeedback.recommendations)
            ? (aiFeedback.recommendations as string[])
            : [],
        }
      : null,
  };
}
