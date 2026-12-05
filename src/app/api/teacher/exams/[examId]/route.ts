import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { syncExamAndAttemptLifecycles } from '@/lib/exam-engine';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { examId } = await context.params;
  const id = Number(examId);
  const exam = await prisma.exam.findUnique({
    where: { id },
    include: { _count: { select: { questions: true } } },
  });

  if (!exam) {
    return NextResponse.json({ error: 'Paket ujian tidak ditemukan' }, { status: 404 });
  }

  if (user.role === 'teacher' && exam.createdById !== user.id) {
    return NextResponse.json({ error: 'Anda hanya dapat mengubah ujian ampuan sendiri' }, { status: 403 });
  }

  const body = await request.json();

  if (body?.status) {
    const nextStatus = String(body.status);
    if (
      (nextStatus === 'published' || nextStatus === 'ongoing') &&
      exam._count.questions === 0
    ) {
      return NextResponse.json(
        { error: 'Minimal 1 soal wajib terdaftar sebelum ujian dipublikasikan' },
        { status: 400 }
      );
    }
  }

  const updateData: Record<string, unknown> = {};
  if (body.title !== undefined) updateData.title = String(body.title).trim();
  if (body.description !== undefined) updateData.description = body.description ? String(body.description) : null;
  if (body.durationMinutes !== undefined) updateData.durationMinutes = Math.max(5, Number(body.durationMinutes));
  if (body.passingGrade !== undefined) updateData.passingGrade = Math.min(100, Math.max(0, Number(body.passingGrade)));
  if (body.maxViolations !== undefined) updateData.maxViolations = Math.max(1, Number(body.maxViolations));
  if (body.violationAction !== undefined) {
    updateData.violationAction = body.violationAction === 'force_submit' ? 'force_submit' : 'lock';
  }
  if (body.randomizeQuestions !== undefined) updateData.randomizeQuestions = Boolean(body.randomizeQuestions);
  if (body.randomizeOptions !== undefined) updateData.randomizeOptions = Boolean(body.randomizeOptions);
  if (body.showReviewAfterGraded !== undefined) updateData.showReviewAfterGraded = Boolean(body.showReviewAfterGraded);
  if (body.announcementText !== undefined) {
    const cleanMsg = body.announcementText ? String(body.announcementText).trim() : '';
    updateData.announcementText = cleanMsg ? cleanMsg.slice(0, 500) : null;
  }
  if (body.startAt !== undefined) updateData.startAt = new Date(body.startAt);
  if (body.endAt !== undefined) updateData.endAt = new Date(body.endAt);
  if (body.status !== undefined) updateData.status = String(body.status);

  const updated = await prisma.exam.update({
    where: { id },
    data: updateData,
  });

  if (Array.isArray(body.classIds)) {
    const classIds = body.classIds.map(Number).filter((n: number) => n > 0);
    if (classIds.length > 0) {
      await prisma.$transaction([
        prisma.examAcademicClass.deleteMany({ where: { examId: id } }),
        prisma.examAcademicClass.createMany({
          data: classIds.map((academicClassId: number) => ({ examId: id, academicClassId })),
        }),
      ]);
    }
  }

  await syncExamAndAttemptLifecycles(id);

  if (body.status) {
    await prisma.systemAuditLog.create({
      data: {
        userId: user.id,
        action: `update_exam_status_${body.status}`,
        subjectType: 'Exam',
        subjectId: id,
        details: { status: body.status },
      },
    });
  }

  return NextResponse.json({ exam: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const { examId } = await context.params;
  const id = Number(examId);
  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) {
    return NextResponse.json({ error: 'Tidak ditemukan' }, { status: 404 });
  }
  if (user.role === 'teacher' && exam.createdById !== user.id) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  await prisma.exam.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
