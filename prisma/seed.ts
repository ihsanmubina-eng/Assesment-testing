import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { buildRuleBasedFallback, computeAttemptScoring } from '../src/lib/formulas.ts';

const prisma = new PrismaClient();

async function seedAiFeedbackForAttempt(attemptId: number) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: { exam: true, topicScores: { include: { topic: true } } },
  });
  if (!attempt) return;
  const rows = attempt.topicScores.map((ts) => ({
    topicId: ts.topicId,
    name: ts.topic.name,
    percentage: ts.percentage,
    level: ts.proficiencyLevel,
    fallbackLow: ts.topic.fallbackAdviceLow,
    fallbackMid: ts.topic.fallbackAdviceMid,
  }));
  const fb = buildRuleBasedFallback(
    attempt.finalPercentage ?? 0,
    attempt.exam.passingGrade,
    Boolean(attempt.isPassed),
    rows
  );
  const weakTopics = rows
    .filter((t) => t.percentage < 60)
    .sort((a, b) => a.percentage - b.percentage)
    .map((t) => ({ topic_id: t.topicId, name: t.name, percentage: t.percentage }));
  const strengthTopics = rows
    .filter((t) => t.percentage >= 80)
    .sort((a, b) => b.percentage - a.percentage)
    .map((t) => ({ topic_id: t.topicId, name: t.name, percentage: t.percentage }));

  await prisma.aiFeedback.upsert({
    where: { attemptId },
    create: {
      attemptId,
      status: 'completed',
      provider: fb.provider,
      weakTopics,
      strengthTopics,
      summaryText: fb.summaryText,
      recommendations: fb.recommendations,
      generatedAt: new Date(),
    },
    update: {
      status: 'completed',
      provider: fb.provider,
      weakTopics,
      strengthTopics,
      summaryText: fb.summaryText,
      recommendations: fb.recommendations,
      generatedAt: new Date(),
    },
  });
}

async function main() {
  // Bersihkan tabel sesuai urutan anak -> induk
  await prisma.systemAuditLog.deleteMany();
  await prisma.examImportBatch.deleteMany();
  await prisma.aiFeedback.deleteMany();
  await prisma.violationLog.deleteMany();
  await prisma.attemptTopicScore.deleteMany();
  await prisma.studentAnswer.deleteMany();
  await prisma.examAttempt.deleteMany();
  await prisma.questionOption.deleteMany();
  await prisma.question.deleteMany();
  await prisma.examAcademicClass.deleteMany();
  await prisma.exam.deleteMany();
  await prisma.topic.deleteMany();
  await prisma.assessmentPeriod.deleteMany();
  await prisma.user.deleteMany();
  await prisma.academicClass.deleteMany();
  await prisma.department.deleteMany();

  const passwordHash = await bcrypt.hash('password123', 10);

  // 1. Departments
  const deptTI = await prisma.department.create({
    data: { code: 'TI', name: 'Teknik Informatika' },
  });
  const deptSI = await prisma.department.create({
    data: { code: 'SI', name: 'Sistem Informasi' },
  });
  await prisma.department.create({
    data: { code: 'MTK', name: 'Matematika Terapan' },
  });

  // 2. Academic Classes
  const classTIA = await prisma.academicClass.create({
    data: { departmentId: deptTI.id, name: 'TI-2026-A', cohortYear: 2026 },
  });
  const classTIB = await prisma.academicClass.create({
    data: { departmentId: deptTI.id, name: 'TI-2026-B', cohortYear: 2026 },
  });
  const classSIA = await prisma.academicClass.create({
    data: { departmentId: deptSI.id, name: 'SI-2026-A', cohortYear: 2026 },
  });

  // 3. Assessment Periods (2024, 2025, 2026 aktif)
  const period2024 = await prisma.assessmentPeriod.create({
    data: {
      name: 'Asesmen Kompetensi 2024',
      year: 2024,
      startDate: new Date('2024-09-01T00:00:00Z'),
      endDate: new Date('2024-12-31T23:59:59Z'),
      isActive: false,
    },
  });
  const period2025 = await prisma.assessmentPeriod.create({
    data: {
      name: 'Asesmen Kompetensi 2025',
      year: 2025,
      startDate: new Date('2025-09-01T00:00:00Z'),
      endDate: new Date('2025-12-31T23:59:59Z'),
      isActive: false,
    },
  });
  const period2026 = await prisma.assessmentPeriod.create({
    data: {
      name: 'Asesmen Kompetensi 2026',
      year: 2026,
      startDate: new Date('2026-01-01T00:00:00Z'),
      endDate: new Date('2027-03-31T23:59:59Z'),
      isActive: true,
    },
  });

  // 4. Topics & Rule-Based Fallback Templates
  const topicALJ = await prisma.topic.create({
    data: {
      code: 'ALJ',
      name: 'Aljabar Linear',
      description: 'Sistem persamaan linear, determinan, invers matriks, dan ruang vektor.',
      fallbackAdviceLow:
        'Latih kembali ekspansi kofaktor determinan matriks 3x3 serta eliminasi Gauss-Jordan untuk mencegah salah tanda negatif pada operasi baris elementer.',
      fallbackAdviceMid:
        'Perkuat analisis syarat keterbalikan matriks (det != 0) dan sifat nilai eigen pada matriks berordo 3x3.',
    },
  });
  const topicKLK = await prisma.topic.create({
    data: {
      code: 'KLK',
      name: 'Kalkulus Dasar',
      description: 'Limit fungsi, aturan rantai turunan, dan integral tentu luas daerah.',
      fallbackAdviceLow:
        'Ulangi konsep dasar turunan fungsi komposisi (aturan rantai) dan teorema dasar kalkulus untuk integral tentu sebelum masuk ke soal luas daerah kurva.',
      fallbackAdviceMid:
        'Tingkatkan ketelitian substitusi batas atas dan batas bawah pada perhitungan integral tentu serta titik stasioner.',
    },
  });
  const topicSTT = await prisma.topic.create({
    data: {
      code: 'STT',
      name: 'Probabilitas & Statistika',
      description: 'Peluang bersyarat, teorema Bayes, ukuran pemusatan, dan distribusi normal.',
      fallbackAdviceLow:
        'Pelajari kembali standardisasi skor-Z pada distribusi normal baku Z = (X - mu)/sigma serta pembacaan luas kurva simetris.',
      fallbackAdviceMid:
        'Latih soal cerita peluang bersyarat dan teorema Bayes agar pemisahan ruang sampel lebih presisi.',
    },
  });
  const topicGEO = await prisma.topic.create({
    data: {
      code: 'GEO',
      name: 'Geometri & Vektor',
      description: 'Hasil kali titik, hasil kali silang, proyeksi ortogonal vektor R3, dan persamaan bidang.',
      fallbackAdviceLow:
        'Kuasai kembali rumus proyeksi skalar dan proyeksi vektor ortogonal (a . b / ||b||^2) b pada ruang berdimensi tiga.',
      fallbackAdviceMid:
        'Periksa kembali perhitungan panjang norma vektor di penyebut saat menentukan sudut kosinus antar dua vektor.',
    },
  });
  const topicDSK = await prisma.topic.create({
    data: {
      code: 'DSK',
      name: 'Matematika Diskrit',
      description: 'Logika proposisi, kombinatorika, induksi matematika, dan lintasan terpendek graf.',
      fallbackAdviceLow:
        'Latih penelusuran algoritma Dijkstra langkah demi langkah pada graf berbobot serta hukum ekuivalensi De Morgan.',
      fallbackAdviceMid:
        'Teliti ulang perbedaan permutasi dan kombinasi dengan syarat pembatas pada soal pencacahan.',
    },
  });

  // 5. Users (Admin, Guru, Mahasiswa)
  const admin = await prisma.user.create({
    data: {
      identityNumber: 'ADM-001',
      name: 'Dr. Hendra Wijaya, M.Kom',
      email: 'admin@asesmenmtk.ac.id',
      password: passwordHash,
      role: 'admin',
    },
  });

  const teacher = await prisma.user.create({
    data: {
      identityNumber: 'NIP-19880412',
      name: 'Ir. Budi Santoso, M.Mat',
      email: 'dosen@asesmenmtk.ac.id',
      password: passwordHash,
      role: 'teacher',
      departmentId: deptTI.id,
    },
  });

  const raka = await prisma.user.create({
    data: {
      identityNumber: '2401082',
      name: 'Raka Pratama',
      email: 'raka@mhs.ac.id',
      password: passwordHash,
      role: 'student',
      departmentId: deptTI.id,
      academicClassId: classTIA.id,
    },
  });

  const nadia = await prisma.user.create({
    data: {
      identityNumber: '2401085',
      name: 'Nadia Putri',
      email: 'nadia@mhs.ac.id',
      password: passwordHash,
      role: 'student',
      departmentId: deptTI.id,
      academicClassId: classTIA.id,
    },
  });

  const fajar = await prisma.user.create({
    data: {
      identityNumber: '2401087',
      name: 'Fajar Nugroho',
      email: 'fajar@mhs.ac.id',
      password: passwordHash,
      role: 'student',
      departmentId: deptTI.id,
      academicClassId: classTIA.id,
    },
  });

  const dimas = await prisma.user.create({
    data: {
      identityNumber: '2401089',
      name: 'Dimas Saputra',
      email: 'dimas@mhs.ac.id',
      password: passwordHash,
      role: 'student',
      departmentId: deptTI.id,
      academicClassId: classTIA.id,
    },
  });

  const peerSpecs = [
    { nim: '2401091', name: 'Sari Dewi', email: 'sari@mhs.ac.id', cls: classTIA.id, dept: deptTI.id },
    { nim: '2401093', name: 'Bagas Adi Pratama', email: 'bagas@mhs.ac.id', cls: classTIA.id, dept: deptTI.id },
    { nim: '2401095', name: 'Putri Maharani', email: 'putri@mhs.ac.id', cls: classTIA.id, dept: deptTI.id },
    { nim: '2401097', name: 'Rizky Ramadhan', email: 'rizky@mhs.ac.id', cls: classTIB.id, dept: deptTI.id },
    { nim: '2402014', name: 'Alya Kartika', email: 'alya@mhs.ac.id', cls: classSIA.id, dept: deptSI.id },
  ];

  const peers = [];
  for (const p of peerSpecs) {
    peers.push(
      await prisma.user.create({
        data: {
          identityNumber: p.nim,
          name: p.name,
          email: p.email,
          password: passwordHash,
          role: 'student',
          departmentId: p.dept,
          academicClassId: p.cls,
        },
      })
    );
  }

  const now = new Date();
  const windowStart = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
  const windowEnd = new Date(now.getTime() + 90 * 24 * 3600 * 1000);

  // 6. Paket Ujian Utama: Asesmen Matematika 2026 (Hybrid PG + Essay, Ongoing)
  const mainExam = await prisma.exam.create({
    data: {
      periodId: period2026.id,
      createdById: teacher.id,
      title: 'Asesmen Matematika 2026',
      description:
        'Evaluasi kompetensi tahunan mencakup Aljabar Linear, Kalkulus Dasar, Probabilitas & Statistika, Geometri Vektor, dan Matematika Diskrit.',
      durationMinutes: 90,
      passingGrade: 70,
      maxViolations: 3,
      violationAction: 'lock',
      randomizeQuestions: false,
      randomizeOptions: false,
      showReviewAfterGraded: true,
      startAt: windowStart,
      endAt: windowEnd,
      status: 'ongoing',
      targetClasses: {
        create: [
          { academicClassId: classTIA.id },
          { academicClassId: classTIB.id },
          { academicClassId: classSIA.id },
        ],
      },
    },
  });

  const mainQuestionsData = [
    {
      topicId: topicALJ.id,
      orderNumber: 1,
      type: 'pg',
      imagePath: '/formulas/aljabar-matriks.svg',
      weight: 10,
      questionText:
        'Perhatikan matriks A berordo 3 × 3 pada gambar di atas. Jika diketahui determinan det(A) = −15, maka nilai konstanta riil k yang memenuhi adalah...',
      correctOptionLabel: 'C',
      options: [
        { label: 'A', optionText: 'k = −2' },
        { label: 'B', optionText: 'k = 0' },
        { label: 'C', optionText: 'k = 1' },
        { label: 'D', optionText: 'k = 3' },
        { label: 'E', optionText: 'k = 5' },
      ],
    },
    {
      topicId: topicKLK.id,
      orderNumber: 2,
      type: 'pg',
      imagePath: '/formulas/kalkulus-integral.svg',
      weight: 10,
      questionText:
        'Berdasarkan grafik fungsi kuadrat f(x) = x² − 2x + 3 pada selang tertutup [0, 3] di atas, luas daerah arsiran L di bawah kurva terhadap sumbu-x adalah...',
      correctOptionLabel: 'B',
      options: [
        { label: 'A', optionText: '6 satuan luas' },
        { label: 'B', optionText: '9 satuan luas' },
        { label: 'C', optionText: '12 satuan luas' },
        { label: 'D', optionText: '15 satuan luas' },
        { label: 'E', optionText: '18 satuan luas' },
      ],
    },
    {
      topicId: topicSTT.id,
      orderNumber: 3,
      type: 'pg',
      imagePath: '/formulas/statistika-normal.svg',
      weight: 10,
      questionText:
        'Skor ujian berdistribusi normal X ~ N(μ = 72, σ² = 64) sebagaimana ilustrasi kurva di atas. Peluang seorang peserta memperoleh skor di antara 64 dan 88 adalah...',
      correctOptionLabel: 'D',
      options: [
        { label: 'A', optionText: '0,1359' },
        { label: 'B', optionText: '0,6826' },
        { label: 'C', optionText: '0,7745' },
        { label: 'D', optionText: '0,8185' },
        { label: 'E', optionText: '0,9544' },
      ],
    },
    {
      topicId: topicGEO.id,
      orderNumber: 4,
      type: 'pg',
      imagePath: '/formulas/geometri-vektor.svg',
      weight: 10,
      questionText:
        'Diketahui vektor a = (2, −1, 2) dan b = (4, 0, −3) pada ruang R³. Vektor proyeksi ortogonal a pada arah b adalah...',
      correctOptionLabel: 'A',
      options: [
        { label: 'A', optionText: '(8/25, 0, −6/25)' },
        { label: 'B', optionText: '(4/5, 0, −3/5)' },
        { label: 'C', optionText: '(16/25, 0, −12/25)' },
        { label: 'D', optionText: '(2/9, −1/9, 2/9)' },
        { label: 'E', optionText: '(−8/25, 0, 6/25)' },
      ],
    },
    {
      topicId: topicDSK.id,
      orderNumber: 5,
      type: 'pg',
      imagePath: '/formulas/diskrit-graf.svg',
      weight: 10,
      questionText:
        'Perhatikan graf berbobot tak-berarah G = (V, E) di atas. Bobot lintasan terpendek dari simpul asal S menuju simpul tujuan T adalah...',
      correctOptionLabel: 'B',
      options: [
        { label: 'A', optionText: '7 (melalui S − B − A − C − T)' },
        { label: 'B', optionText: '8 (melalui S − B − C − T)' },
        { label: 'C', optionText: '9 (melalui S − A − C − T)' },
        { label: 'D', optionText: '11 (melalui S − B − D − T)' },
        { label: 'E', optionText: '13 (melalui S − A − B − D − T)' },
      ],
    },
    {
      topicId: topicALJ.id,
      orderNumber: 6,
      type: 'pg',
      imagePath: null,
      weight: 10,
      questionText:
        'Jika matriks P = [[3, 2], [5, 4]], maka jumlah seluruh elemen pada matriks invers P⁻¹ adalah...',
      correctOptionLabel: 'A',
      options: [
        { label: 'A', optionText: '0' },
        { label: 'B', optionText: '1' },
        { label: 'C', optionText: '2' },
        { label: 'D', optionText: '−1' },
        { label: 'E', optionText: '5' },
      ],
    },
    {
      topicId: topicKLK.id,
      orderNumber: 7,
      type: 'essay',
      imagePath: '/formulas/kalkulus-integral.svg',
      weight: 20,
      questionText:
        'Tentukan persamaan garis singgung kurva f(x) = x² − 2x + 3 di titik yang berabsis x = 3, kemudian jelaskan langkah penurunan gradiennya secara sistematis.',
      essayRubric:
        '1) Hitung f(3) = 9 - 6 + 3 = 6 sehingga titik singgung (3, 6) [5 poin]. 2) Turunan f\'(x) = 2x - 2, maka gradien m = f\'(3) = 4 [8 poin]. 3) Persamaan garis y - 6 = 4(x - 3) atau y = 4x - 6 [7 poin].',
      options: [],
    },
    {
      topicId: topicDSK.id,
      orderNumber: 8,
      type: 'essay',
      imagePath: '/formulas/diskrit-graf.svg',
      weight: 20,
      questionText:
        'Tuliskan urutan relaksasi jarak simpul menggunakan algoritma Dijkstra dari simpul S hingga mencapai simpul T pada graf di atas.',
      essayRubric:
        'Inisialisasi d(S)=0. Iterasi 1: pilih S, update d(B)=2, d(A)=4 [6 poin]. Iterasi 2: pilih B, update d(A)=min(4, 2+1)=3, d(C)=2+3=5, d(D)=2+6=8 [8 poin]. Iterasi 3-4: pilih A lalu C, update d(T)=5+2=7 atau jelaskan rute valid sesuai bobot graf: S->B(2)->C(5)->T(7) [6 poin].',
      options: [],
    },
  ];

  const createdMainQuestions = [];
  for (const qd of mainQuestionsData) {
    const q = await prisma.question.create({
      data: {
        examId: mainExam.id,
        topicId: qd.topicId,
        orderNumber: qd.orderNumber,
        type: qd.type,
        imagePath: qd.imagePath,
        weight: qd.weight,
        questionText: qd.questionText,
        correctOptionLabel: qd.correctOptionLabel ?? null,
        essayRubric: qd.essayRubric ?? null,
        options:
          qd.options.length > 0
            ? {
                create: qd.options,
              }
            : undefined,
      },
    });
    createdMainQuestions.push(q);
  }

  // 7. Paket Ujian Kedua: Evaluasi Cepat Full PG 2026 (100% PG untuk demo auto-grade instan)
  const quickPgExam = await prisma.exam.create({
    data: {
      periodId: period2026.id,
      createdById: teacher.id,
      title: 'Evaluasi Diagnostik Cepat MTK 2026 (Full PG)',
      description:
        'Sesi diagnostik 100% Pilihan Ganda (5 soal). Hasil skor akhir, Radar Chart Peta Topik, dan Saran Belajar AI langsung rilis otomatis begitu dikumpulkan.',
      durationMinutes: 30,
      passingGrade: 70,
      maxViolations: 3,
      violationAction: 'lock',
      randomizeQuestions: false,
      randomizeOptions: false,
      showReviewAfterGraded: true,
      startAt: windowStart,
      endAt: windowEnd,
      status: 'ongoing',
      targetClasses: {
        create: [{ academicClassId: classTIA.id }, { academicClassId: classTIB.id }],
      },
    },
  });

  const quickPgData = [
    {
      topicId: topicALJ.id,
      orderNumber: 1,
      imagePath: '/formulas/aljabar-matriks.svg',
      questionText: 'Jika det(A) = −15 pada matriks 3 × 3 di atas, maka nilai k adalah...',
      correctOptionLabel: 'C',
      options: [
        { label: 'A', optionText: '−2' },
        { label: 'B', optionText: '0' },
        { label: 'C', optionText: '1' },
        { label: 'D', optionText: '3' },
      ],
    },
    {
      topicId: topicKLK.id,
      orderNumber: 2,
      imagePath: '/formulas/kalkulus-integral.svg',
      questionText: 'Nilai dari integral tentu ∫₀³ (x² − 2x + 3) dx adalah...',
      correctOptionLabel: 'B',
      options: [
        { label: 'A', optionText: '6' },
        { label: 'B', optionText: '9' },
        { label: 'C', optionText: '12' },
        { label: 'D', optionText: '15' },
      ],
    },
    {
      topicId: topicSTT.id,
      orderNumber: 3,
      imagePath: '/formulas/statistika-normal.svg',
      questionText: 'Untuk X ~ N(72, 64), skor baku Z bagi nilai X = 88 adalah...',
      correctOptionLabel: 'D',
      options: [
        { label: 'A', optionText: 'Z = −1,0' },
        { label: 'B', optionText: 'Z = 1,0' },
        { label: 'C', optionText: 'Z = 1,5' },
        { label: 'D', optionText: 'Z = 2,0' },
      ],
    },
    {
      topicId: topicGEO.id,
      orderNumber: 4,
      imagePath: '/formulas/geometri-vektor.svg',
      questionText: 'Hasil kali titik (dot product) antara a = (2, −1, 2) dan b = (4, 0, −3) adalah...',
      correctOptionLabel: 'B',
      options: [
        { label: 'A', optionText: '−2' },
        { label: 'B', optionText: '2' },
        { label: 'C', optionText: '8' },
        { label: 'D', optionText: '14' },
      ],
    },
    {
      topicId: topicDSK.id,
      orderNumber: 5,
      imagePath: '/formulas/diskrit-graf.svg',
      questionText: 'Banyaknya himpunan bagian dari himpunan simpul V pada graf 6 simpul di atas adalah...',
      correctOptionLabel: 'C',
      options: [
        { label: 'A', optionText: '32' },
        { label: 'B', optionText: '48' },
        { label: 'C', optionText: '64' },
        { label: 'D', optionText: '128' },
      ],
    },
  ];

  const createdQuickQuestions = [];
  for (const qd of quickPgData) {
    createdQuickQuestions.push(
      await prisma.question.create({
        data: {
          examId: quickPgExam.id,
          topicId: qd.topicId,
          orderNumber: qd.orderNumber,
          type: 'pg',
          imagePath: qd.imagePath,
          weight: 20,
          questionText: qd.questionText,
          correctOptionLabel: qd.correctOptionLabel,
          options: { create: qd.options },
        },
      })
    );
  }

  // 8. Skenario Live Monitor: Nadia (TERKUNCI 3/3 strike) & Fajar (IN_PROGRESS)
  const mainOrder = {
    questions: createdMainQuestions.map((q) => q.id),
    options: Object.fromEntries(
      createdMainQuestions
        .filter((q) => q.type === 'pg')
        .map((q) => [String(q.id), ['A', 'B', 'C', 'D', 'E']])
    ),
  };

  const nadiaAttempt = await prisma.examAttempt.create({
    data: {
      examId: mainExam.id,
      userId: nadia.id,
      questionOrder: mainOrder,
      startedAt: new Date(now.getTime() - 28 * 60 * 1000),
      endsAt: new Date(now.getTime() + 62 * 60 * 1000),
      status: 'locked',
      maxPossibleScore: 100,
      violationCount: 3,
      lastHeartbeatAt: new Date(now.getTime() - 45 * 1000),
      deviceInfo: {
        device_type: 'mobile',
        os: 'Android 15',
        browser: 'Chrome Mobile',
        supports_fullscreen: true,
      },
      violations: {
        create: [
          {
            violationType: 'tab_switch',
            strikeNumber: 1,
            occurredAt: new Date(now.getTime() - 20 * 60 * 1000),
            metadata: { note: 'Berpindah tab ke notifikasi pesan' },
          },
          {
            violationType: 'window_blur',
            strikeNumber: 2,
            occurredAt: new Date(now.getTime() - 11 * 60 * 1000),
            metadata: { note: 'Layar kehilangan fokus aplikasi' },
          },
          {
            violationType: 'exit_fullscreen',
            strikeNumber: 3,
            occurredAt: new Date(now.getTime() - 3 * 60 * 1000),
            metadata: { note: 'Keluar dari mode layar penuh' },
          },
        ],
      },
    },
  });

  for (let i = 0; i < 4; i += 1) {
    await prisma.studentAnswer.create({
      data: {
        attemptId: nadiaAttempt.id,
        questionId: createdMainQuestions[i].id,
        selectedOptionLabel: createdMainQuestions[i].correctOptionLabel,
        answeredAt: new Date(now.getTime() - 15 * 60 * 1000),
      },
    });
  }

  const fajarAttempt = await prisma.examAttempt.create({
    data: {
      examId: mainExam.id,
      userId: fajar.id,
      questionOrder: mainOrder,
      startedAt: new Date(now.getTime() - 35 * 60 * 1000),
      endsAt: new Date(now.getTime() + 55 * 60 * 1000),
      status: 'in_progress',
      maxPossibleScore: 100,
      violationCount: 1,
      lastHeartbeatAt: new Date(now.getTime() - 10 * 1000),
      deviceInfo: {
        device_type: 'desktop',
        os: 'Windows 11',
        browser: 'Chrome 132',
        supports_fullscreen: true,
      },
      violations: {
        create: [
          {
            violationType: 'exit_fullscreen',
            strikeNumber: 1,
            occurredAt: new Date(now.getTime() - 18 * 60 * 1000),
            metadata: { note: 'Tombol Esc ditekan' },
          },
        ],
      },
    },
  });

  for (let i = 0; i < 6; i += 1) {
    await prisma.studentAnswer.create({
      data: {
        attemptId: fajarAttempt.id,
        questionId: createdMainQuestions[i].id,
        selectedOptionLabel: i % 2 === 0 ? createdMainQuestions[i].correctOptionLabel : 'D',
        isFlagged: i === 3,
        answeredAt: new Date(now.getTime() - 5 * 60 * 1000),
      },
    });
  }

  // 9. Skenario Antrean Koreksi Essay (Dimas Saputra -> waiting_grading)
  const dimasAttempt = await prisma.examAttempt.create({
    data: {
      examId: mainExam.id,
      userId: dimas.id,
      questionOrder: mainOrder,
      startedAt: new Date(now.getTime() - 80 * 60 * 1000),
      endsAt: new Date(now.getTime() + 10 * 60 * 1000),
      submittedAt: new Date(now.getTime() - 12 * 60 * 1000),
      status: 'waiting_grading',
      totalEarnedScore: 50,
      maxPossibleScore: 100,
      violationCount: 0,
      deviceInfo: {
        device_type: 'mobile',
        os: 'iOS 18',
        browser: 'Safari',
        supports_fullscreen: false,
      },
    },
  });

  for (const q of createdMainQuestions) {
    if (q.type === 'pg') {
      const correct = q.orderNumber !== 2; // salah 1 di kalkulus
      await prisma.studentAnswer.create({
        data: {
          attemptId: dimasAttempt.id,
          questionId: q.id,
          selectedOptionLabel: correct ? q.correctOptionLabel : 'A',
          isCorrect: correct,
          earnedScore: correct ? q.weight : 0,
          answeredAt: new Date(now.getTime() - 25 * 60 * 1000),
        },
      });
    } else if (q.orderNumber === 7) {
      await prisma.studentAnswer.create({
        data: {
          attemptId: dimasAttempt.id,
          questionId: q.id,
          essayAnswer:
            'Substitusi x = 3 menghasilkan f(3) = 3^2 - 2(3) + 3 = 6, sehingga titik singgungnya (3, 6).\nTurunan pertama fungsi adalah f\'(x) = 2x - 2. Maka gradien m = f\'(3) = 2(3) - 2 = 4.\nPersamaan garis singgung: y - 6 = 4(x - 3) -> y = 4x - 6.',
          earnedScore: null,
          answeredAt: new Date(now.getTime() - 18 * 60 * 1000),
        },
      });
    } else {
      await prisma.studentAnswer.create({
        data: {
          attemptId: dimasAttempt.id,
          questionId: q.id,
          essayAnswer:
            'Mulai dari S (jarak 0), tetangga terdekat B dengan bobot 2 dan A bobot 4. Dari B kita relaksasi simpul A menjadi 2+1 = 3, serta simpul C menjadi 2+3 = 5. Dari C langsung menuju T dengan bobot 5+2 = 7.',
          earnedScore: null,
          answeredAt: new Date(now.getTime() - 14 * 60 * 1000),
        },
      });
    }
  }

  // 10. Skenario 5 Peserta Graded di Asesmen Matematika 2026 (Analitik Kelas + Radar Benchmark)
  const peerProfiles = [
    // Kalkulus sengaja dibuat menantang se-angkatan (<60% rata-rata) agar sorotan merah Dashboard Guru tampil autentik
    { pgCorrectOrders: [1, 3, 4, 5, 6], essay7: 11, essay8: 18, strikes: 0 }, // Sari: 89% (Lulus, tapi KLK ~36%)
    { pgCorrectOrders: [1, 3, 5, 6], essay7: 9, essay8: 16, strikes: 1 }, // Bagas: 75% (Lulus)
    { pgCorrectOrders: [1, 2, 3, 4, 5, 6], essay7: 16, essay8: 18, strikes: 0 }, // Putri: 94% (Lulus)
    { pgCorrectOrders: [1, 4, 6], essay7: 6, essay8: 10, strikes: 2 }, // Rizky: 56% (Tidak Lulus, Kurang di Kalkulus & Statistika)
    { pgCorrectOrders: [1, 3, 4, 5], essay7: 10, essay8: 14, strikes: 0 }, // Alya: 74% (Lulus)
  ];

  for (let idx = 0; idx < peers.length; idx += 1) {
    const student = peers[idx];
    const prof = peerProfiles[idx];

    const attempt = await prisma.examAttempt.create({
      data: {
        examId: mainExam.id,
        userId: student.id,
        questionOrder: mainOrder,
        startedAt: new Date(now.getTime() - 180 * 60 * 1000),
        endsAt: new Date(now.getTime() - 90 * 60 * 1000),
        submittedAt: new Date(now.getTime() - 95 * 60 * 1000),
        status: 'graded',
        violationCount: prof.strikes,
        deviceInfo: {
          device_type: idx % 2 === 0 ? 'desktop' : 'mobile',
          os: idx % 2 === 0 ? 'Windows 11' : 'Android 14',
          browser: 'Chrome',
          supports_fullscreen: true,
        },
      },
    });

    const scoringInputs = [];
    for (const q of createdMainQuestions) {
      let earned = 0;
      if (q.type === 'pg') {
        const ok = prof.pgCorrectOrders.includes(q.orderNumber);
        earned = ok ? q.weight : 0;
        await prisma.studentAnswer.create({
          data: {
            attemptId: attempt.id,
            questionId: q.id,
            selectedOptionLabel: ok ? q.correctOptionLabel : 'E',
            isCorrect: ok,
            earnedScore: earned,
            answeredAt: new Date(now.getTime() - 100 * 60 * 1000),
          },
        });
      } else {
        earned = q.orderNumber === 7 ? prof.essay7 : prof.essay8;
        await prisma.studentAnswer.create({
          data: {
            attemptId: attempt.id,
            questionId: q.id,
            essayAnswer: 'Langkah penyelesaian persamaan garis singgung dan lintasan terpendek graf terlampir.',
            earnedScore: earned,
            gradedById: teacher.id,
            gradedAt: new Date(now.getTime() - 60 * 60 * 1000),
            teacherNote:
              earned >= 15
                ? 'Langkah aljabar dan kesimpulan akhir tepat.'
                : 'Perhatikan kembali ketelitian substitusi turunan fungsi.',
            answeredAt: new Date(now.getTime() - 98 * 60 * 1000),
          },
        });
      }
      scoringInputs.push({
        questionId: q.id,
        topicId: q.topicId,
        weight: q.weight,
        earnedScore: earned,
      });
    }

    const computed = computeAttemptScoring(scoringInputs, mainExam.passingGrade);
    await prisma.examAttempt.update({
      where: { id: attempt.id },
      data: {
        totalEarnedScore: computed.totalEarnedScore,
        maxPossibleScore: computed.maxPossibleScore,
        finalPercentage: computed.finalPercentage,
        isPassed: computed.isPassed,
      },
    });

    for (const ts of computed.topicScores) {
      await prisma.attemptTopicScore.create({
        data: {
          attemptId: attempt.id,
          topicId: ts.topicId,
          earnedScore: ts.earnedScore,
          maxScore: ts.maxScore,
          percentage: ts.percentage,
          proficiencyLevel: ts.proficiencyLevel,
        },
      });
    }

    await seedAiFeedbackForAttempt(attempt.id);
  }

  // 11. Riwayat Longitudinal Raka Pratama (2024 & 2025 Archived) agar Raka punya Rapor Graded siap dilihat + Tren Tahunan!
  const exam2024 = await prisma.exam.create({
    data: {
      periodId: period2024.id,
      createdById: teacher.id,
      title: 'Asesmen Kompetensi Dasar Matematika 2024',
      description: 'Evaluasi tahun pertama dasar kompetensi kuantitatif.',
      durationMinutes: 90,
      passingGrade: 70,
      maxViolations: 3,
      violationAction: 'lock',
      startAt: new Date('2024-10-10T08:00:00Z'),
      endAt: new Date('2024-10-10T12:00:00Z'),
      status: 'archived',
      targetClasses: { create: [{ academicClassId: classTIA.id }] },
    },
  });

  const exam2025 = await prisma.exam.create({
    data: {
      periodId: period2025.id,
      createdById: teacher.id,
      title: 'Asesmen Kompetensi Menengah Matematika 2025',
      description: 'Evaluasi tahun kedua pemetaan aljabar, kalkulus, dan probabilitas.',
      durationMinutes: 90,
      passingGrade: 70,
      maxViolations: 3,
      violationAction: 'lock',
      startAt: new Date('2025-10-12T08:00:00Z'),
      endAt: new Date('2025-10-12T12:00:00Z'),
      status: 'archived',
      targetClasses: { create: [{ academicClassId: classTIA.id }] },
    },
  });

  const histSpecs = [
    {
      exam: exam2024,
      date: new Date('2024-10-10T09:20:00Z'),
      scores: [
        { topicId: topicALJ.id, pct: 72 },
        { topicId: topicKLK.id, pct: 48 },
        { topicId: topicSTT.id, pct: 65 },
        { topicId: topicGEO.id, pct: 70 },
        { topicId: topicDSK.id, pct: 75 },
      ],
    },
    {
      exam: exam2025,
      date: new Date('2025-10-12T09:15:00Z'),
      scores: [
        { topicId: topicALJ.id, pct: 84 },
        { topicId: topicKLK.id, pct: 54 },
        { topicId: topicSTT.id, pct: 76 },
        { topicId: topicGEO.id, pct: 78 },
        { topicId: topicDSK.id, pct: 82 },
      ],
    },
  ];

  for (const h of histSpecs) {
    const avg =
      Math.round(
        (h.scores.reduce((acc, s) => acc + s.pct, 0) / h.scores.length) * 100
      ) / 100;
    const att = await prisma.examAttempt.create({
      data: {
        examId: h.exam.id,
        userId: raka.id,
        startedAt: new Date(h.date.getTime() - 75 * 60 * 1000),
        endsAt: h.date,
        submittedAt: h.date,
        status: 'graded',
        totalEarnedScore: avg,
        maxPossibleScore: 100,
        finalPercentage: avg,
        isPassed: avg >= 70,
        violationCount: 0,
      },
    });
    for (const sc of h.scores) {
      await prisma.attemptTopicScore.create({
        data: {
          attemptId: att.id,
          topicId: sc.topicId,
          earnedScore: sc.pct * 0.2,
          maxScore: 20,
          percentage: sc.pct,
          proficiencyLevel: sc.pct < 60 ? 'kurang' : sc.pct < 80 ? 'cukup' : 'baik',
        },
      });
    }
    await seedAiFeedbackForAttempt(att.id);
  }

  // Audit Log awal
  await prisma.systemAuditLog.createMany({
    data: [
      {
        userId: admin.id,
        action: 'activate_period',
        subjectType: 'AssessmentPeriod',
        subjectId: period2026.id,
        details: { year: 2026, name: period2026.name },
        ipAddress: '127.0.0.1',
      },
      {
        userId: teacher.id,
        action: 'publish_exam',
        subjectType: 'Exam',
        subjectId: mainExam.id,
        details: { title: mainExam.title, questionsCount: createdMainQuestions.length },
        ipAddress: '127.0.0.1',
      },
    ],
  });

  console.log('Seed AsesmenMTK berhasil dijalankan:', {
    exams: [mainExam.title, quickPgExam.title],
    demoUsers: ['2401082 (Mahasiswa)', 'NIP-19880412 (Dosen)', 'ADM-001 (Admin)'],
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
