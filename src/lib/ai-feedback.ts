import { prisma } from '@/lib/prisma';
import { buildRuleBasedFallback } from '@/lib/formulas';

export interface TopicInsightItem {
  topic_id: number;
  name: string;
  percentage: number;
}

interface GeneratedInsight {
  provider: 'gemini' | 'groq' | 'rule_based_fallback';
  summaryText: string;
  recommendations: string[];
}

async function tryExternalAiProvider(
  anonymizedPayload: {
    final_percentage: number;
    passing_grade: number;
    is_passed: boolean;
    topics: Array<{ topic_name: string; percentage: number; level: string }>;
  }
): Promise<GeneratedInsight | null> {
  const prompt = [
    'Anda adalah dosen pembimbing akademik Matematika perguruan tinggi.',
    'Analisis data capaian asesmen teranonimisasi berikut dan berikan output HANYA berupa JSON valid dengan format:',
    '{"summary_text": "2-3 kalimat analisis objektif Bahasa Indonesia", "recommendations": ["poin 1", "poin 2", "poin 3"]}',
    'Berikan tepat 3 sampai 4 rekomendasi belajar konkret tanpa kata sambutan, tanpa tanda seru, dan tanpa menyebut identitas peserta.',
    `Data: ${JSON.stringify(anonymizedPayload)}`,
  ].join('\n');

  if (process.env.GEMINI_API_KEY) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.summary_text && Array.isArray(parsed.recommendations) && parsed.recommendations.length >= 2) {
            return {
              provider: 'gemini',
              summaryText: String(parsed.summary_text),
              recommendations: parsed.recommendations.slice(0, 5).map(String),
            };
          }
        }
      }
    } catch {
      // Fall through to Groq or Rule-Based Fallback
    }
  }

  if (process.env.GROQ_API_KEY) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          response_format: { type: 'json_object' },
          temperature: 0.3,
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const raw = json?.choices?.[0]?.message?.content;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.summary_text && Array.isArray(parsed.recommendations) && parsed.recommendations.length >= 2) {
            return {
              provider: 'groq',
              summaryText: String(parsed.summary_text),
              recommendations: parsed.recommendations.slice(0, 5).map(String),
            };
          }
        }
      }
    } catch {
      // Fall through to Rule-Based Fallback
    }
  }

  return null;
}

export async function generateOrGetAiFeedback(attemptId: number, forceRegenerate = false) {
  const existing = await prisma.aiFeedback.findUnique({ where: { attemptId } });
  if (existing && existing.status === 'completed' && !forceRegenerate) {
    return existing;
  }

  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      exam: true,
      topicScores: { include: { topic: true } },
    },
  });

  if (!attempt || attempt.status !== 'graded') {
    return existing;
  }

  const topicRows = attempt.topicScores.map((ts) => ({
    topicId: ts.topicId,
    name: ts.topic.name,
    percentage: ts.percentage,
    level: ts.proficiencyLevel,
    fallbackLow: ts.topic.fallbackAdviceLow,
    fallbackMid: ts.topic.fallbackAdviceMid,
  }));

  const weakTopics: TopicInsightItem[] = topicRows
    .filter((t) => t.percentage < 60)
    .sort((a, b) => a.percentage - b.percentage)
    .map((t) => ({ topic_id: t.topicId, name: t.name, percentage: t.percentage }));

  const strengthTopics: TopicInsightItem[] = topicRows
    .filter((t) => t.percentage >= 80)
    .sort((a, b) => b.percentage - a.percentage)
    .map((t) => ({ topic_id: t.topicId, name: t.name, percentage: t.percentage }));

  const anonymizedPayload = {
    final_percentage: attempt.finalPercentage ?? 0,
    passing_grade: attempt.exam.passingGrade,
    is_passed: Boolean(attempt.isPassed),
    topics: topicRows.map((t) => ({
      topic_name: t.name,
      percentage: t.percentage,
      level: t.level,
    })),
  };

  const aiResult =
    (await tryExternalAiProvider(anonymizedPayload)) ??
    buildRuleBasedFallback(
      attempt.finalPercentage ?? 0,
      attempt.exam.passingGrade,
      Boolean(attempt.isPassed),
      topicRows
    );

  return prisma.aiFeedback.upsert({
    where: { attemptId },
    create: {
      attemptId,
      status: 'completed',
      provider: aiResult.provider,
      weakTopics: weakTopics as unknown as object,
      strengthTopics: strengthTopics as unknown as object,
      summaryText: aiResult.summaryText,
      recommendations: aiResult.recommendations as unknown as object,
      generatedAt: new Date(),
    },
    update: {
      status: 'completed',
      provider: aiResult.provider,
      weakTopics: weakTopics as unknown as object,
      strengthTopics: strengthTopics as unknown as object,
      summaryText: aiResult.summaryText,
      recommendations: aiResult.recommendations as unknown as object,
      errorMessage: null,
      generatedAt: new Date(),
    },
  });
}
