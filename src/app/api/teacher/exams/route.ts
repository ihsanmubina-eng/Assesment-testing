import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const body = await request.json();
  const title = String(body?.title ?? '').trim();
  const periodId = Number(body?.periodId ?? 0);
  const durationMinutes = Math.max(5, Number(body?.durationMinutes ?? 90));
  const passingGrade = Math.min(100, Math.max(0, Number(body?.passingGrade ?? 70)));
  const maxViolations = Math.max(1, Number(body?.maxViolations ?? 3));
  const violationAction = body?.violationAction === 'force_submit' ? 'force_submit' : 'lock';
  const classIds: number[] = Array.isArray(body?.classIds)
    ? body.classIds.map(Number).filter((n: number) => n > 0)
    : [];

  if (!title || !periodId || classIds.length === 0) {
    return NextResponse.json(
      { error: 'Judul, periode tahunan, dan minimal satu kelas target wajib diisi' },
      { status: 400 }
    );
  }

  const startAt = body?.startAt ? new Date(body.startAt) : new Date();
  const endAt = body?.endAt
    ? new Date(body.endAt)
    : new Date(Date.now() + 30 * 24 * 3600 * 1000);

  const exam = await prisma.exam.create({
    data: {
      periodId,
      createdById: user.id,
      title,
      description: body?.description ? String(body.description) : null,
      durationMinutes,
      passingGrade,
      maxViolations,
      violationAction,
      randomizeQuestions: Boolean(body?.randomizeQuestions ?? true),
      randomizeOptions: Boolean(body?.randomizeOptions ?? true),
      showReviewAfterGraded: Boolean(body?.showReviewAfterGraded ?? false),
      startAt,
      endAt,
      status: 'draft',
      targetClasses: {
        create: classIds.map((academicClassId) => ({ academicClassId })),
      },
    },
  });

  await prisma.systemAuditLog.create({
    data: {
      userId: user.id,
      action: 'create_exam',
      subjectType: 'Exam',
      subjectId: exam.id,
      details: { title: exam.title },
    },
  });

  return NextResponse.json({ exam });
}
