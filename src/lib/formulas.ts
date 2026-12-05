// Formula Baku sesuai PRD Bagian 1.5

export type ProficiencyLevel = 'kurang' | 'cukup' | 'baik';

export interface QuestionScoreInput {
  questionId: number;
  topicId: number;
  weight: number;
  earnedScore: number;
}

export interface TopicScoreResult {
  topicId: number;
  earnedScore: number;
  maxScore: number;
  percentage: number;
  proficiencyLevel: ProficiencyLevel;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculatePercentage(earned: number, maxWeight: number): number {
  if (maxWeight <= 0) return 0;
  return round2((earned / maxWeight) * 100);
}

export function getProficiencyLevel(percentage: number): ProficiencyLevel {
  if (percentage < 60) return 'kurang';
  if (percentage < 80) return 'cukup';
  return 'baik';
}

export function computeAttemptScoring(
  items: QuestionScoreInput[],
  passingGrade: number
): {
  totalEarnedScore: number;
  maxPossibleScore: number;
  finalPercentage: number;
  isPassed: boolean;
  topicScores: TopicScoreResult[];
} {
  let totalEarned = 0;
  let totalMax = 0;
  const byTopic = new Map<number, { earned: number; max: number }>();

  for (const item of items) {
    const earned = Math.max(0, Math.min(item.weight, item.earnedScore || 0));
    totalEarned += earned;
    totalMax += item.weight;

    const current = byTopic.get(item.topicId) ?? { earned: 0, max: 0 };
    current.earned += earned;
    current.max += item.weight;
    byTopic.set(item.topicId, current);
  }

  const finalPercentage = calculatePercentage(totalEarned, totalMax);
  const topicScores: TopicScoreResult[] = Array.from(byTopic.entries()).map(
    ([topicId, agg]) => {
      const pct = calculatePercentage(agg.earned, agg.max);
      return {
        topicId,
        earnedScore: round2(agg.earned),
        maxScore: round2(agg.max),
        percentage: pct,
        proficiencyLevel: getProficiencyLevel(pct),
      };
    }
  );

  return {
    totalEarnedScore: round2(totalEarned),
    maxPossibleScore: round2(totalMax),
    finalPercentage,
    isPassed: finalPercentage >= passingGrade,
    topicScores,
  };
}

export function computeServerEndsAt(
  startedAt: Date,
  durationMinutes: number,
  examEndAt: Date
): Date {
  const byDuration = startedAt.getTime() + durationMinutes * 60 * 1000;
  return new Date(Math.min(byDuration, examEndAt.getTime()));
}

export function computeRemainingSeconds(endsAt: Date, now: Date = new Date()): number {
  return Math.max(0, Math.floor((endsAt.getTime() - now.getTime()) / 1000));
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildRuleBasedFallback(
  finalPercentage: number,
  passingGrade: number,
  isPassed: boolean,
  topicRows: Array<{
    topicId: number;
    name: string;
    percentage: number;
    level: string;
    fallbackLow: string | null;
    fallbackMid: string | null;
  }>
): {
  provider: 'rule_based_fallback';
  summaryText: string;
  recommendations: string[];
} {
  const sortedAsc = [...topicRows].sort((a, b) => a.percentage - b.percentage);
  const weak = sortedAsc.filter((t) => t.percentage < 60);
  const mid = sortedAsc.filter((t) => t.percentage >= 60 && t.percentage < 80);
  const strong = [...topicRows]
    .filter((t) => t.percentage >= 80)
    .sort((a, b) => b.percentage - a.percentage);

  const statusText = isPassed
    ? `melampaui batas KKM (${passingGrade})`
    : `belum mencapai batas KKM (${passingGrade})`;

  const weakNames = weak.map((w) => `${w.name} (${w.percentage}%)`).join(', ');
  const strongNames = strong.map((s) => `${s.name} (${s.percentage}%)`).join(', ');

  let summaryText = `Capaian kompetensi akhir tercatat sebesar ${finalPercentage}% dan ${statusText}. `;
  if (weak.length > 0) {
    summaryText += `Perhatian utama perlu difokuskan pada topik ${weakNames} yang masih berada di bawah ambang penguasaan dasar 60%.`;
  } else if (mid.length > 0) {
    summaryText += `Tidak ada topik di kategori kurang, namun ketelitian pengerjaan pada ${mid.map((m) => m.name).join(', ')} masih dapat ditingkatkan ke level mahir.`;
  } else {
    summaryText += `Seluruh topik yang diujikan telah dikuasai dengan sangat baik di atas 80%.`;
  }

  const recommendations: string[] = [];

  for (const w of weak) {
    recommendations.push(
      w.fallbackLow?.trim() ||
        `Pelajari ulang konsep fondasi pada materi ${w.name} dan kerjakan bertahap 5–10 soal latihan bertingkat sebelum beralih ke soal terapan.`
    );
  }

  for (const m of mid) {
    if (recommendations.length >= 4) break;
    recommendations.push(
      m.fallbackMid?.trim() ||
        `Perkuat ketelitian aljabar dan langkah penyelesaian pada materi ${m.name} agar skor naik konsisten di atas 80%.`
    );
  }

  if (strong.length > 0 && recommendations.length < 5) {
    recommendations.push(
      `Pertahankan penguasaan kuat pada ${strongNames} sebagai fondasi penyelesaian masalah lintas topik di tahun asesmen berikutnya.`
    );
  }

  if (recommendations.length < 3) {
    recommendations.push(
      'Evaluasi kembali soal dengan bobot tertinggi dan biasakan menuliskan langkah verifikasi akhir sebelum mengumpulkan jawaban.'
    );
  }

  return {
    provider: 'rule_based_fallback',
    summaryText,
    recommendations: recommendations.slice(0, 5),
  };
}

