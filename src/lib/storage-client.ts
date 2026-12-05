import { createClient } from '@supabase/supabase-js';

const ALLOWED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'svg']);
const MAX_BYTES = 2 * 1024 * 1024; // 2 MB sesuai PRD Bagian 1.4 Modul B

export function validateImageMeta(filename: string, sizeBytes: number): string | null {
  if (filename.includes('..') || filename.includes('\\')) {
    return `Nama file tidak valid: ${filename}`;
  }
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return `Format gambar ${filename} tidak didukung (gunakan .png, .jpg, .jpeg, .webp)`;
  }
  if (sizeBytes > MAX_BYTES) {
    return `Ukuran file ${filename} melebihi batas maksimal 2 MB`;
  }
  return null;
}

/**
 * Mengunggah gambar rumus MTK langsung dari browser ke Supabase Storage
 * (menghindari limit payload 4.5 MB API Route Vercel).
 * Jika env Supabase belum diisi (mode prototipe lokal), otomatis fallback ke `/api/upload`.
 */
export async function uploadFormulaImage(
  file: Blob,
  originalFilename: string,
  examId: number
): Promise<string> {
  const validationError = validateImageMeta(originalFilename, file.size);
  if (validationError) {
    throw new Error(validationError);
  }

  const ext = originalFilename.split('.').pop()?.toLowerCase() ?? 'png';
  const safePath = `questions/${examId}/${crypto.randomUUID()}.${ext}`;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const bucket = process.env.NEXT_PUBLIC_SUPABASE_BUCKET || 'math-images';

  if (supabaseUrl && supabaseAnonKey) {
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const { error } = await supabase.storage.from(bucket).upload(safePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
    });
    if (error) {
      throw new Error(`Gagal unggah ke Supabase Storage: ${error.message}`);
    }
    const { data } = supabase.storage.from(bucket).getPublicUrl(safePath);
    return data.publicUrl;
  }

  // Fallback prototipe lokal (menyimpan per file <= 2MB ke public/uploads/...)
  const form = new FormData();
  form.append('file', file, originalFilename);
  form.append('examId', String(examId));

  const res = await fetch('/api/upload', {
    method: 'POST',
    body: form,
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error || 'Gagal mengunggah gambar rumus');
  }
  return String(json.url);
}
