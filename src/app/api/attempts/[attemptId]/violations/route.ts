import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { recordAttemptViolation } from '@/lib/exam-engine';

const VALID_TYPES = new Set([
  'exit_fullscreen',
  'tab_switch',
  'window_blur',
  'copy_paste',
  'devtools',
  'right_click',
  'side_panel',
  'print_screen',
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getSessionUser();
  if (!user || user.role !== 'student') {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { attemptId } = await context.params;
  const id = Number(attemptId);

  const attempt = await prisma.examAttempt.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });

  if (!attempt || attempt.userId !== user.id) {
    return NextResponse.json({ error: 'Sesi tidak ditemukan' }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const rawType = String(body?.violationType ?? 'tab_switch');
  const violationType = VALID_TYPES.has(rawType) ? rawType : 'tab_switch';

  const result = await recordAttemptViolation(attempt.id, violationType, body?.metadata);
  return NextResponse.json(result);
}
