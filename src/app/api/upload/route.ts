import { NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { getSessionUser } from '@/lib/auth';

const ALLOWED_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'svg']);
const MAX_SIZE = 2 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return NextResponse.json({ error: 'Tidak memiliki akses' }, { status: 403 });
  }

  const formData = await request.formData();
  const file = formData.get('file');
  const examId = Number(formData.get('examId') ?? 0);

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'File gambar tidak ditemukan' }, { status: 400 });
  }

  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: 'Ukuran gambar maksimal 2 MB' }, { status: 400 });
  }

  const rawName = file.name || 'formula.png';
  const ext = rawName.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_EXT.has(ext) || rawName.includes('..')) {
    return NextResponse.json(
      { error: 'Format file wajib .png, .jpg, .jpeg, atau .webp' },
      { status: 400 }
    );
  }

  const folderName = examId > 0 ? String(examId) : 'drafts';
  const filename = `${crypto.randomUUID()}.${ext}`;
  const relDir = path.join('uploads', 'questions', folderName);
  const absDir = path.join(process.cwd(), 'public', relDir);

  await fs.mkdir(absDir, { recursive: true });
  const bytes = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(absDir, filename), bytes);

  return NextResponse.json({
    url: `/${relDir.replace(/\\/g, '/')}/${filename}`,
  });
}
