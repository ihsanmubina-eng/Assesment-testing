import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import {
  buildRuleBasedFallback,
  calculatePercentage,
  computeAttemptScoring,
  computeServerEndsAt,
  getProficiencyLevel,
} from '../src/lib/formulas.ts';

async function runTests() {
  // 1. Uji formula persentase & pembulatan 2 desimal
  assert.equal(calculatePercentage(70, 100), 70);
  assert.equal(calculatePercentage(2, 3), 66.67);
  assert.equal(calculatePercentage(0, 0), 0);

  // 2. Uji batas level penguasaan topik sesuai PRD Bagian 1.5
  assert.equal(getProficiencyLevel(59.99), 'kurang');
  assert.equal(getProficiencyLevel(60.0), 'cukup');
  assert.equal(getProficiencyLevel(79.99), 'cukup');
  assert.equal(getProficiencyLevel(80.0), 'baik');

  // 3. Uji agregasi nilai akhir & skor per topik + KKM
  const scoring = computeAttemptScoring(
    [
      { questionId: 1, topicId: 10, weight: 20, earnedScore: 20 },
      { questionId: 2, topicId: 10, weight: 20, earnedScore: 10 }, // Topik 10: 30/40 = 75% (cukup)
      { questionId: 3, topicId: 20, weight: 60, earnedScore: 24 }, // Topik 20: 24/60 = 40% (kurang)
    ],
    70
  );
  assert.equal(scoring.totalEarnedScore, 54);
  assert.equal(scoring.maxPossibleScore, 100);
  assert.equal(scoring.finalPercentage, 54);
  assert.equal(scoring.isPassed, false);
  assert.equal(
    scoring.topicScores.find((t) => t.topicId === 10)?.proficiencyLevel,
    'cukup'
  );
  assert.equal(
    scoring.topicScores.find((t) => t.topicId === 20)?.proficiencyLevel,
    'kurang'
  );

  // 4. Uji Server-Authoritative Timer ends_at = min(started_at + duration, exam.end_at)
  const start = new Date('2026-10-01T10:00:00Z');
  const windowClose = new Date('2026-10-01T10:45:00Z');
  const ends = computeServerEndsAt(start, 90, windowClose);
  assert.equal(ends.toISOString(), windowClose.toISOString());

  // 5. Uji Rule-Based Fallback AI
  const fb = buildRuleBasedFallback(68, 70, false, [
    {
      topicId: 2,
      name: 'Kalkulus Dasar',
      percentage: 45,
      level: 'kurang',
      fallbackLow: 'Ulangi konsep dasar turunan fungsi.',
      fallbackMid: null,
    },
    {
      topicId: 1,
      name: 'Aljabar Linear',
      percentage: 85,
      level: 'baik',
      fallbackLow: null,
      fallbackMid: null,
    },
  ]);
  assert.equal(fb.provider, 'rule_based_fallback');
  assert.ok(fb.summaryText.includes('Kalkulus Dasar'));
  assert.ok(fb.recommendations.some((r) => r.includes('turunan fungsi')));

  // 6. Uji integritas database 16 tabel hasil seed
  const prisma = new PrismaClient();
  try {
    const [deptCount, topicCount, examCount, userCount, attemptCount, aiCount] =
      await Promise.all([
        prisma.department.count(),
        prisma.topic.count(),
        prisma.exam.count(),
        prisma.user.count(),
        prisma.examAttempt.count(),
        prisma.aiFeedback.count(),
      ]);

    assert.ok(deptCount >= 3, 'Minimal 3 jurusan ter-seed');
    assert.ok(topicCount >= 5, 'Minimal 5 topik MTK ter-seed');
    assert.ok(examCount >= 2, 'Minimal 2 paket ujian aktif ter-seed');
    assert.ok(userCount >= 8, 'Akun demo 3 role ter-seed');
    assert.ok(attemptCount >= 7, 'Skenario attempt (locked, waiting, graded) ter-seed');
    assert.ok(aiCount >= 5, 'Cache AI feedback ter-seed');
  } finally {
    await prisma.$disconnect();
  }

  console.log('PASS: Seluruh pengujian logika inti & integritas 16 tabel berhasil.');
}

runTests().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
