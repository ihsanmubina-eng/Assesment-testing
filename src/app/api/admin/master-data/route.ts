import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

async function checkAdmin() {
  const user = await getSessionUser();
  if (!user || user.role !== 'admin') return null;
  return user;
}

export async function POST(request: Request) {
  const admin = await checkAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Khusus Admin' }, { status: 403 });
  }

  const body = await request.json();
  const entity = String(body?.entity ?? '');

  try {
    if (entity === 'period') {
      const year = Number(body.year);
      const name = String(body.name ?? `Asesmen Kompetensi ${year}`).trim();
      const isActive = Boolean(body.isActive);

      if (isActive) {
        await prisma.assessmentPeriod.updateMany({ data: { isActive: false } });
      }

      const period = await prisma.assessmentPeriod.create({
        data: {
          name,
          year,
          startDate: new Date(body.startDate || `${year}-01-01`),
          endDate: new Date(body.endDate || `${year}-12-31`),
          isActive,
        },
      });
      return NextResponse.json({ item: period });
    }

    if (entity === 'department') {
      const dept = await prisma.department.create({
        data: {
          code: String(body.code ?? '').trim().toUpperCase(),
          name: String(body.name ?? '').trim(),
        },
      });
      return NextResponse.json({ item: dept });
    }

    if (entity === 'class') {
      const cls = await prisma.academicClass.create({
        data: {
          departmentId: Number(body.departmentId),
          name: String(body.name ?? '').trim(),
          cohortYear: Number(body.cohortYear || new Date().getFullYear()),
        },
      });
      return NextResponse.json({ item: cls });
    }

    if (entity === 'topic') {
      const topic = await prisma.topic.create({
        data: {
          code: String(body.code ?? '').trim().toUpperCase(),
          name: String(body.name ?? '').trim(),
          description: body.description ? String(body.description).trim() : null,
          fallbackAdviceLow: body.fallbackAdviceLow ? String(body.fallbackAdviceLow).trim() : null,
          fallbackAdviceMid: body.fallbackAdviceMid ? String(body.fallbackAdviceMid).trim() : null,
          isActive: true,
        },
      });
      return NextResponse.json({ item: topic });
    }

    if (entity === 'user') {
      const hash = await bcrypt.hash(String(body.password || 'password123'), 10);
      const created = await prisma.user.create({
        data: {
          identityNumber: String(body.identityNumber ?? '').trim(),
          name: String(body.name ?? '').trim(),
          email: String(body.email ?? '').trim().toLowerCase(),
          password: hash,
          role: ['admin', 'teacher', 'student'].includes(body.role)
            ? body.role
            : 'student',
          departmentId: body.departmentId ? Number(body.departmentId) : null,
          academicClassId: body.academicClassId ? Number(body.academicClassId) : null,
          isActive: true,
        },
      });
      return NextResponse.json({ item: { id: created.id, name: created.name } });
    }

    return NextResponse.json({ error: 'Entitas tidak dikenali' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyimpan data master' },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const admin = await checkAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Khusus Admin' }, { status: 403 });
  }

  const body = await request.json();
  const entity = String(body?.entity ?? '');
  const id = Number(body?.id ?? 0);

  try {
    if (entity === 'period_activate') {
      await prisma.$transaction([
        prisma.assessmentPeriod.updateMany({ data: { isActive: false } }),
        prisma.assessmentPeriod.update({ where: { id }, data: { isActive: true } }),
        prisma.systemAuditLog.create({
          data: {
            userId: admin.id,
            action: 'activate_period',
            subjectType: 'AssessmentPeriod',
            subjectId: id,
          },
        }),
      ]);
      return NextResponse.json({ ok: true });
    }

    if (entity === 'topic') {
      const updated = await prisma.topic.update({
        where: { id },
        data: {
          name: body.name !== undefined ? String(body.name).trim() : undefined,
          description: body.description !== undefined ? String(body.description) : undefined,
          fallbackAdviceLow:
            body.fallbackAdviceLow !== undefined ? String(body.fallbackAdviceLow) : undefined,
          fallbackAdviceMid:
            body.fallbackAdviceMid !== undefined ? String(body.fallbackAdviceMid) : undefined,
          isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
        },
      });
      return NextResponse.json({ item: updated });
    }

    if (entity === 'user_toggle') {
      const updated = await prisma.user.update({
        where: { id },
        data: { isActive: Boolean(body.isActive) },
      });
      return NextResponse.json({ item: { id: updated.id, isActive: updated.isActive } });
    }

    return NextResponse.json({ error: 'Aksi tidak dikenali' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memperbarui data' },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const admin = await checkAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Khusus Admin' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const entity = searchParams.get('entity');
  const id = Number(searchParams.get('id') ?? 0);

  try {
    if (entity === 'department') await prisma.department.delete({ where: { id } });
    else if (entity === 'class') await prisma.academicClass.delete({ where: { id } });
    else if (entity === 'topic') await prisma.topic.delete({ where: { id } });
    else if (entity === 'period') await prisma.assessmentPeriod.delete({ where: { id } });
    else if (entity === 'user') {
      if (id === admin.id) {
        return NextResponse.json(
          { error: 'Tidak dapat menghapus akun yang sedang aktif' },
          { status: 400 }
        );
      }
      await prisma.user.delete({ where: { id } });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Data tidak dapat dihapus karena masih digunakan oleh ujian atau peserta' },
      { status: 400 }
    );
  }
}
