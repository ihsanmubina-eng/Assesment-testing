# AsesmenMTK — Prototipe Fullstack (Next.js + Prisma + Supabase + Vercel)

Platform asesmen kompetensi Matematika tahunan dengan ruang ujian CBT terproteksi, koreksi hybrid Pilihan Ganda & Essay, **Dual-View Competency Chart** (Radar Peta Topik & Line Tren Tahunan), saran belajar AI terpersonalisasi dengan *Rule-Based Fallback*, serta ekspor laporan Excel (3 sheet) & PDF.

## Menjalankan Prototipe Lokal

```bash
npm install
npm run db:setup
npm run dev
```

Buka `http://localhost:3000`.

### Akun Demo Siap Uji (Kata sandi seluruh akun: `password123`)

| Role | Identifier (NIM / NIP) | Skenario Uji |
| --- | --- | --- |
| **Mahasiswa** | `2401082` (Raka Pratama) | Siap masuk Ruang Tunggu & CBT (Hybrid maupun Full PG) + memiliki riwayat Rapor Longitudinal 2024–2025 |
| **Mahasiswa** | `2401085` (Nadia Putri) | Sesi berstatus **TERKUNCI** (`3/3` strike) untuk menguji fitur **Unlock Sesi** |
| **Mahasiswa** | `2401089` (Dimas Saputra) | Sesi berstatus **Menunggu Koreksi Guru** untuk menguji koreksi Essay |
| **Dosen** | `NIP-19880412` (Ir. Budi Santoso) | Dashboard Analitik, Bank Soal + Import Excel/ZIP, Live Preview, Monitoring Live, Koreksi Essay |
| **Admin** | `ADM-001` (Dr. Hendra Wijaya) | Akses penuh + Data Master (Periode, Jurusan/Kelas, Topik & Fallback, Import Mahasiswa, Audit Log) |

## Deploy ke Vercel + Supabase Free Tier

1. Buat project baru di **Supabase** (PostgreSQL + Storage bucket publik bernama `math-images`).
2. Ubah skema Prisma dari SQLite lokal ke PostgreSQL produksi:
   ```bash
   npm run db:use-supabase
   ```
3. Isi variabel environment di Vercel sesuai `.env.example` (`DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, dan opsional `GEMINI_API_KEY` / `GROQ_API_KEY`).
4. Jalankan `npx prisma db push` ke database Supabase, lalu deploy ke Vercel.
# Assesment-testing
# Assesment-testing
# Assesment-testing
# Assesment-testing
# Assesment-testing
# Assesment-testing
