import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

interface StudentImportRow {
  rowNumber: number;
  nim: string;
  nama: string;
  email: string;
  kode_jurusan: string;
  nama_kelas: string;
  password_default?: string;
}

export async function POST(request: Request) {
  const admin = await getSessionUser();
  if (!admin || admin.role !== 'admin') {
    return NextResponse.json({ error: 'Khusus Admin' }, { status: 403 });
  }

  const body = await request.json();
  const rows: StudentImportRow[] = Array.isArray(body?.rows) ? body.rows : [];

  const departments = await prisma.department.findMany();
  const classes = await prisma.academicClass.findMany();

  const deptByCode = new Map(departments.map((d) => [d.code.toLowerCase(), d.id]));
  const classByName = new Map(classes.map((c) => [c.name.toLowerCase(), c]));

  let successCount = 0;
  const errors: Array<{ row: number; message: string }> = [];

  for (const r of rows) {
    const rowNum = Number(r.rowNumber || 0);
    const nim = String(r.nim ?? '').trim();
    const nama = String(r.nama ?? '').trim();
    const email = String(r.email ?? '').trim().toLowerCase();
    const deptCode = String(r.kode_jurusan ?? '').trim().toLowerCase();
    const className = String(r.nama_kelas ?? '').trim().toLowerCase();
    const rawPass = String(r.password_default || 'password123').trim();

    if (!nim || !nama || !email) {
      errors.push({ row: rowNum, message: 'NIM, nama, dan email wajib diisi.' });
      continue;
    }

    const deptId = deptByCode.get(deptCode);
    if (!deptId) {
      errors.push({
        row: rowNum,
        message: `Kode jurusan '${r.kode_jurusan}' tidak ditemukan.`,
      });
      continue;
    }

    const cls = classByName.get(className);
    if (!cls) {
      errors.push({
        row: rowNum,
        message: `Kelas '${r.nama_kelas}' belum terdaftar di Data Master.`,
      });
      continue;
    }

    const password = await bcrypt.hash(rawPass, 10);

    try {
      await prisma.user.upsert({
        where: { identityNumber: nim },
        create: {
          identityNumber: nim,
          name: nama,
          email,
          password,
          role: 'student',
          departmentId: deptId,
          academicClassId: cls.id,
          isActive: true,
        },
        update: {
          name: nama,
          email,
          departmentId: deptId,
          academicClassId: cls.id,
        },
      });
      successCount += 1;
    } catch {
      errors.push({
        row: rowNum,
        message: `NIM ${nim} atau email ${email} berbenturan dengan akun lain.`,
      });
    }
  }

  await prisma.systemAuditLog.create({
    data: {
      userId: admin.id,
      action: 'import_students',
      subjectType: 'User',
      subjectId: admin.id,
      details: { total: rows.length, successCount, failedCount: errors.length },
    },
  });

  return NextResponse.json({
    totalRows: rows.length,
    successCount,
    failedCount: errors.length,
    errors,
  });
}
