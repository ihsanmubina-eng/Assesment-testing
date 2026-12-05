import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { startOrResumeAttempt } from '@/lib/exam-engine';

export async function POST(
  request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const user = await getSessionUser();
  if (!user || user.role !== 'student') {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { examId } = await context.params;
  const body = await request.json().catch(() => ({}));

  try {
    const { attempt, deviceSessionToken } = await startOrResumeAttempt(
      Number(examId),
      user.id,
      body?.deviceInfo
    );

    return NextResponse.json({
      attemptId: attempt.id,
      status: attempt.status,
      endsAt: attempt.endsAt.toISOString(),
      deviceSessionToken,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memulai sesi ujian' },
      { status: 400 }
    );
  }
}
