import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { computeRemainingSeconds } from '@/lib/formulas';

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { attemptId } = await context.params;
  const id = Number(attemptId);
  const body = await request.json();
  const reason = String(body?.reason ?? '').trim();

  if (reason.length < 4) {
    return NextResponse.json(
      { error: 'Alasan pembukaan kunci wajib diisi minimal 4 karakter' },
      { status: 400 }
    );
  }

  const attempt = await prisma.examAttempt.findUnique({
    where: { id },
    include: { exam: true },
  });

  if (!attempt) {
    return NextResponse.json({ error: 'Sesi tidak ditemukan' }, { status: 404 });
  }

  const now = new Date();
  if (computeRemainingSeconds(attempt.endsAt, now) <= 0) {
    return NextResponse.json(
      { error: 'Waktu pengerjaan peserta telah habis sehingga sesi tidak dapat dibuka kembali' },
      { status: 400 }
    );
  }

  const currentMax = attempt.maxViolationsOverride ?? attempt.exam.maxViolations;
  const nextMax = Math.max(currentMax + 1, attempt.violationCount + 1);

  const updated = await prisma.examAttempt.update({
    where: { id },
    data: {
      status: 'in_progress',
      maxViolationsOverride: nextMax,
      unlockedById: user.id,
      unlockReason: reason,
      unlockedAt: now,
    },
  });

  await prisma.systemAuditLog.create({
    data: {
      userId: user.id,
      action: 'unlock_attempt',
      subjectType: 'ExamAttempt',
      subjectId: id,
      details: {
        reason,
        previousViolations: attempt.violationCount,
        newMaxViolations: nextMax,
      },
    },
  });

  return NextResponse.json({ ok: true, attempt: updated });
}
