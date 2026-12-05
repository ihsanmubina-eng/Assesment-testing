import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { submitAttempt } from '@/lib/exam-engine';
import { prisma } from '@/lib/prisma';

export async function POST(
  _request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { attemptId } = await context.params;
  const id = Number(attemptId);

  const updated = await submitAttempt(id, true);

  await prisma.systemAuditLog.create({
    data: {
      userId: user.id,
      action: 'force_submit_attempt',
      subjectType: 'ExamAttempt',
      subjectId: id,
      details: { status: updated?.status },
    },
  });

  return NextResponse.json({ ok: true, attempt: updated });
}
