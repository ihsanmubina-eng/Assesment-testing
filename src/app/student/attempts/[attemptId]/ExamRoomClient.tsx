'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  Flag,
  LayoutGrid,
  Lock,
  Megaphone,
  NotebookPen,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { FormulaImage } from '@/components/exam/FormulaImage';
import { cn, formatCountdown } from '@/lib/utils';

interface ExamQuestionItem {
  id: number;
  type: 'pg' | 'essay';
  topicName: string;
  weight: number;
  questionText: string;
  imagePath: string | null;
  options: Array<{
    label: string;
    optionText: string;
    imagePath: string | null;
  }>;
}

interface AnswerState {
  selectedOptionLabel: string | null;
  essayAnswer: string;
  isFlagged: boolean;
}

interface ExamRoomProps {
  attempt: {
    id: number;
    examTitle: string;
    studentIdentityNumber: string;
    announcementText: string | null;
    status: 'in_progress' | 'locked';
    remainingSeconds: number;
    violationCount: number;
    maxViolations: number;
    violationAction: string;
  };
  questions: ExamQuestionItem[];
  initialAnswers: Record<number, AnswerState>;
}

const MATH_SYMBOLS = [
  '∫',
  '∑',
  '√',
  'π',
  '≤',
  '≥',
  '≠',
  '±',
  '∞',
  '²',
  '³',
  'θ',
  '→',
  '×',
  '÷',
];

const VIOLATION_LABELS: Record<string, string> = {
  exit_fullscreen: 'Keluar dari mode layar penuh (Fullscreen)',
  tab_switch: 'Berpindah tab browser atau meminimalkan aplikasi',
  window_blur: 'Fokus jendela ujian berpindah ke aplikasi lain',
  copy_paste: 'Percobaan menyalin atau menempel teks terdeteksi',
  devtools: 'Percobaan membuka alat inspeksi browser terdeteksi',
  right_click: 'Klik kanan pada area ujian terproteksi',
  side_panel: 'Panel samping browser (DevTools / Asisten AI) terdeteksi terbuka',
  print_screen: 'Percobaan tangkapan layar (PrintScreen) terdeteksi',
};

export function ExamRoomClient({
  attempt,
  questions,
  initialAnswers,
}: ExamRoomProps) {
  const router = useRouter();
  const offlineStorageKey = `asesmen_offline_queue_${attempt.id}`;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, AnswerState>>(initialAnswers);
  const [remainingSeconds, setRemainingSeconds] = useState(attempt.remainingSeconds);
  const [sessionStatus, setSessionStatus] = useState<
    'in_progress' | 'locked' | 'session_replaced'
  >(attempt.status);

  const [strikeCount, setStrikeCount] = useState(attempt.violationCount);
  const [maxStrikes, setMaxStrikes] = useState(attempt.maxViolations);
  const [warningModal, setWarningModal] = useState<{
    open: boolean;
    type: string;
    strike: number;
    max: number;
  } | null>(null);

  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [isOnline, setIsOnline] = useState(true);
  const [needsFullscreenPrompt, setNeedsFullscreenPrompt] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [gridFilter, setGridFilter] = useState<'all' | 'unanswered' | 'flagged'>('all');
  const [announcement, setAnnouncement] = useState<string | null>(
    attempt.announcementText
  );
  const [toast, setToast] = useState<string | null>(null);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [scratchpadText, setScratchpadText] = useState('');

  const scratchpadKey = `asesmen_scratchpad_${attempt.id}`;
  const lastViolationAtRef = useRef<number>(0);
  const violationInFlightRef = useRef(false);
  const essayDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const essayTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isSubmittingRef = useRef(false);
  const warnedFiveMinRef = useRef(attempt.remainingSeconds <= 300);
  const prevStatusRef = useRef(attempt.status);
  const prevAnnouncementRef = useRef(attempt.announcementText);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((cur) => (cur === message ? null : cur));
    }, 4000);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(scratchpadKey);
      if (saved) setScratchpadText(saved);
    } catch {
      // ignore storage errors
    }
  }, [scratchpadKey]);

  const currentQuestion = questions[currentIndex];

  const isQuestionAnswered = useCallback((q: ExamQuestionItem, st?: AnswerState) => {
    if (!st) return false;
    if (q.type === 'pg') return Boolean(st.selectedOptionLabel);
    return st.essayAnswer.trim().length > 0;
  }, []);

  const stats = useMemo(() => {
    let answered = 0;
    let flagged = 0;
    for (const q of questions) {
      const st = answers[q.id];
      if (isQuestionAnswered(q, st)) answered += 1;
      if (st?.isFlagged) flagged += 1;
    }
    return {
      answered,
      unanswered: questions.length - answered,
      flagged,
    };
  }, [questions, answers, isQuestionAnswered]);

  const queueOfflinePayload = useCallback(
    (item: {
      questionId: number;
      selectedOptionLabel?: string | null;
      essayAnswer?: string | null;
      isFlagged?: boolean;
    }) => {
      try {
        const raw = localStorage.getItem(offlineStorageKey);
        const existing: Record<string, typeof item> = raw ? JSON.parse(raw) : {};
        existing[String(item.questionId)] = {
          ...(existing[String(item.questionId)] ?? {}),
          ...item,
        };
        localStorage.setItem(offlineStorageKey, JSON.stringify(existing));
      } catch {
        // Ignore storage quota errors
      }
    },
    [offlineStorageKey]
  );

  const flushOfflineQueue = useCallback(async () => {
    try {
      const raw = localStorage.getItem(offlineStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const items = Object.values(parsed);
      if (items.length === 0) return;

      setSaveStatus('saving');
      const res = await fetch(`/api/attempts/${attempt.id}/answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      if (res.ok) {
        localStorage.removeItem(offlineStorageKey);
        setSaveStatus('saved');
      }
    } catch {
      setSaveStatus('offline');
    }
  }, [attempt.id, offlineStorageKey]);

  const persistAnswer = useCallback(
    async (payload: {
      questionId: number;
      selectedOptionLabel?: string | null;
      essayAnswer?: string | null;
      isFlagged?: boolean;
    }) => {
      if (sessionStatus !== 'in_progress') return;
      if (!navigator.onLine) {
        setIsOnline(false);
        setSaveStatus('offline');
        queueOfflinePayload(payload);
        return;
      }

      setSaveStatus('saving');
      try {
        const res = await fetch(`/api/attempts/${attempt.id}/answers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          setSaveStatus('saved');
        } else {
          const json = await res.json().catch(() => ({}));
          if (json?.status === 'locked') {
            setSessionStatus('locked');
          }
        }
      } catch {
        setIsOnline(false);
        setSaveStatus('offline');
        queueOfflinePayload(payload);
      }
    },
    [attempt.id, queueOfflinePayload, sessionStatus]
  );

  const handleFinalSubmit = useCallback(async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    if (essayDebounceRef.current) {
      clearTimeout(essayDebounceRef.current);
    }
    await flushOfflineQueue();

    try {
      const res = await fetch(`/api/attempts/${attempt.id}/submit`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) {
        setSubmitError(
          json?.error || 'Gagal mengumpulkan jawaban. Silakan coba kembali.'
        );
        isSubmittingRef.current = false;
        setSubmitting(false);
        return;
      }
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => undefined);
      }
      const baseRedirect = json?.redirectUrl || '/student/dashboard';
      const submittedFlag =
        json?.status === 'graded' ? 'graded' : 'waiting_grading';
      const nextUrl = baseRedirect.includes('?')
        ? baseRedirect
        : `${baseRedirect}?submitted=${submittedFlag}`;
      router.push(nextUrl);
      router.refresh();
    } catch {
      setSubmitError(
        'Koneksi terputus saat mengumpulkan jawaban. Periksa internet Anda lalu coba lagi.'
      );
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  }, [attempt.id, flushOfflineQueue, router]);

  // 1-second local countdown + auto-submit when 0
  useEffect(() => {
    if (sessionStatus === 'session_replaced') return;
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 301 && prev > 1 && !warnedFiveMinRef.current) {
          warnedFiveMinRef.current = true;
          showToast('Sisa waktu tinggal 5 menit. Periksa kembali jawaban Anda.');
        }
        if (prev <= 1) {
          clearInterval(timer);
          void handleFinalSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [handleFinalSubmit, sessionStatus, showToast]);

  // Server-Authoritative Heartbeat (every 30s when in_progress, every 5s when locked so Teacher Unlock reflects fast!)
  useEffect(() => {
    const intervalMs = sessionStatus === 'locked' ? 5_000 : 30_000;

    const ping = async () => {
      if (!navigator.onLine) {
        setIsOnline(false);
        setSaveStatus('offline');
        return;
      }
      try {
        const deviceSessionToken = sessionStorage.getItem(
          `asesmen_device_token_${attempt.id}`
        );
        const res = await fetch(`/api/attempts/${attempt.id}/heartbeat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceSessionToken }),
        });
        if (!res.ok) return;
        const data = await res.json();

        setRemainingSeconds(Number(data.remainingSeconds ?? 0));
        setStrikeCount(Number(data.violationCount ?? 0));
        setMaxStrikes(Number(data.maxViolations ?? maxStrikes));

        if (data.status === 'session_replaced') {
          setSessionStatus('session_replaced');
          return;
        }
        if (data.status === 'graded') {
          router.push(`/student/reports/${attempt.id}`);
          return;
        }
        if (data.status === 'waiting_grading') {
          router.push('/student/dashboard');
          return;
        }
        if (data.status === 'locked') {
          setSessionStatus('locked');
        } else if (data.status === 'in_progress') {
          if (prevStatusRef.current === 'locked') {
            showToast('Sesi Anda telah dibuka kunci oleh pengawas.');
          }
          setSessionStatus('in_progress');
        }
        prevStatusRef.current = data.status;

        const nextAnnouncement = data.announcementText ?? null;
        if (nextAnnouncement !== prevAnnouncementRef.current) {
          prevAnnouncementRef.current = nextAnnouncement;
          setAnnouncement(nextAnnouncement);
          if (nextAnnouncement) {
            showToast('Pengumuman baru dari pengawas ujian.');
          }
        }
      } catch {
        // Offline resilience: do not trigger strike
      }
    };

    const id = setInterval(ping, intervalMs);
    return () => clearInterval(id);
  }, [attempt.id, maxStrikes, router, sessionStatus]);

  // Online / Offline listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      showToast('Koneksi pulih. Menyinkronkan jawaban lokal ke server...');
      void flushOfflineQueue();
    };
    const onOffline = () => {
      setIsOnline(false);
      setSaveStatus('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushOfflineQueue]);

  // Mesin Anti-Curang Adaptif (Desktop Fullscreen + Mobile/iOS Visibility + Dedup Multi-Event)
  const triggerViolation = useCallback(
    async (violationType: string, metadata?: Record<string, unknown>) => {
      if (isSubmittingRef.current || sessionStatus !== 'in_progress') return;
      if (violationInFlightRef.current) return;
      const now = Date.now();
      // Dedup singkat (1,5 detik) agar 1 aksi (misal Alt+Tab -> blur + visibilitychange + fullscreenchange) tidak dihitung ganda.
      // Di-reset otomatis saat peserta masuk kembali ke mode Fullscreen sehingga keluar fullscreen ke-2 selalu langsung terdeteksi.
      if (now - lastViolationAtRef.current < 1500) return;
      lastViolationAtRef.current = now;
      violationInFlightRef.current = true;

      try {
        const res = await fetch(`/api/attempts/${attempt.id}/violations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ violationType, metadata }),
        });
        if (!res.ok) return;
        const data = await res.json();

        setStrikeCount(data.strike);
        setMaxStrikes(data.max);

        if (data.action === 'force_submit' || data.action === 'expired') {
          if (document.fullscreenElement) {
            await document.exitFullscreen().catch(() => undefined);
          }
          router.push(
            data.status === 'graded'
              ? `/student/reports/${attempt.id}`
              : '/student/dashboard'
          );
          return;
        }

        if (data.action === 'lock') {
          setWarningModal(null);
          setNeedsFullscreenPrompt(false);
          setSessionStatus('locked');
          return;
        }

        setWarningModal({
          open: true,
          type: violationType,
          strike: data.strike,
          max: data.max,
        });
      } catch {
        // Jika offline, jangan kunci klien secara keliru
      } finally {
        violationInFlightRef.current = false;
      }
    },
    [attempt.id, router, sessionStatus]
  );

  useEffect(() => {
    if (sessionStatus !== 'in_progress') {
      setNeedsFullscreenPrompt(false);
      return;
    }

    const isDesktop =
      typeof window !== 'undefined' &&
      !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) &&
      Boolean(document.documentElement?.requestFullscreen);

    if (isDesktop && !document.fullscreenElement) {
      setNeedsFullscreenPrompt(true);
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void triggerViolation('tab_switch', { source: 'visibilitychange' });
      }
    };

    const onWindowBlur = () => {
      void triggerViolation('window_blur', { source: 'blur' });
    };

    const onFullscreenChange = () => {
      if (!isDesktop) return;
      if (document.fullscreenElement) {
        // Reset cooldown segera setelah kembali ke fullscreen agar keluar fullscreen berikutnya langsung terpicu
        lastViolationAtRef.current = 0;
        setNeedsFullscreenPrompt(false);
      } else if (!isSubmittingRef.current) {
        setNeedsFullscreenPrompt(true);
        void triggerViolation('exit_fullscreen', { source: 'fullscreenchange' });
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onCopyCutPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      void triggerViolation('copy_paste', { eventType: e.type });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (
        e.key === 'F12' ||
        (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key))
      ) {
        e.preventDefault();
        void triggerViolation('devtools', { key: e.key });
        return;
      }

      if (e.key === 'PrintScreen') {
        e.preventDefault();
        void triggerViolation('print_screen', { key: 'PrintScreen' });
        return;
      }

      if (ctrlOrMeta && ['c', 'v', 'x', 'u', 'p', 's'].includes(key)) {
        e.preventDefault();
        if (['c', 'v', 'x'].includes(key)) {
          void triggerViolation('copy_paste', { key });
        }
      }
    };

    // Deteksi panel samping (Chrome Ask Gemini / Edge Copilot / Docked DevTools) saat jendela menyusut signifikan di desktop
    const onResize = () => {
      if (!isDesktop || isSubmittingRef.current) return;
      const widthDiff = window.outerWidth - window.innerWidth;
      const heightDiff = window.outerHeight - window.innerHeight;
      if (document.fullscreenElement && (widthDiff > 220 || heightDiff > 220)) {
        void triggerViolation('side_panel', { widthDiff, heightDiff });
      }
    };

    const onDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('copy', onCopyCutPaste);
    document.addEventListener('cut', onCopyCutPaste);
    document.addEventListener('paste', onCopyCutPaste);
    document.addEventListener('dragstart', onDragStart);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('copy', onCopyCutPaste);
      document.removeEventListener('cut', onCopyCutPaste);
      document.removeEventListener('paste', onCopyCutPaste);
      document.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [sessionStatus, triggerViolation]);

  function selectPgOption(questionId: number, label: string) {
    setAnswers((prev) => {
      const current = prev[questionId] ?? {
        selectedOptionLabel: null,
        essayAnswer: '',
        isFlagged: false,
      };
      const updated = { ...current, selectedOptionLabel: label };
      void persistAnswer({
        questionId,
        selectedOptionLabel: label,
        isFlagged: updated.isFlagged,
      });
      return { ...prev, [questionId]: updated };
    });
  }

  function updateEssayText(questionId: number, value: string) {
    setAnswers((prev) => {
      const current = prev[questionId] ?? {
        selectedOptionLabel: null,
        essayAnswer: '',
        isFlagged: false,
      };
      return { ...prev, [questionId]: { ...current, essayAnswer: value } };
    });

    if (essayDebounceRef.current) {
      clearTimeout(essayDebounceRef.current);
    }
    setSaveStatus('saving');
    essayDebounceRef.current = setTimeout(() => {
      void persistAnswer({ questionId, essayAnswer: value });
    }, 1500);
  }

  function toggleFlag(questionId: number) {
    setAnswers((prev) => {
      const current = prev[questionId] ?? {
        selectedOptionLabel: null,
        essayAnswer: '',
        isFlagged: false,
      };
      const nextFlag = !current.isFlagged;
      void persistAnswer({ questionId, isFlagged: nextFlag });
      return { ...prev, [questionId]: { ...current, isFlagged: nextFlag } };
    });
  }

  function goToQuestion(index: number) {
    if (essayDebounceRef.current && currentQuestion?.type === 'essay') {
      clearTimeout(essayDebounceRef.current);
      const st = answers[currentQuestion.id];
      if (st) {
        void persistAnswer({
          questionId: currentQuestion.id,
          essayAnswer: st.essayAnswer,
        });
      }
    }
    setCurrentIndex(index);
    setDrawerOpen(false);
  }

  function insertMathSymbol(symbol: string) {
    if (!currentQuestion || currentQuestion.type !== 'essay') return;
    const el = essayTextareaRef.current;
    const currentText = answers[currentQuestion.id]?.essayAnswer ?? '';
    if (el) {
      const start = el.selectionStart ?? currentText.length;
      const end = el.selectionEnd ?? currentText.length;
      const next =
        currentText.slice(0, start) + symbol + currentText.slice(end);
      updateEssayText(currentQuestion.id, next);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + symbol.length, start + symbol.length);
      });
    } else {
      updateEssayText(currentQuestion.id, currentText + symbol);
    }
  }

  function updateScratchpad(val: string) {
    setScratchpadText(val);
    try {
      localStorage.setItem(scratchpadKey, val);
    } catch {
      // ignore quota errors
    }
  }

  // Shortcut keyboard tenang (hanya aktif jika fokus tidak sedang mengetik di textarea/input & tidak ada modal terbuka)
  useEffect(() => {
    if (
      sessionStatus !== 'in_progress' ||
      warningModal?.open ||
      needsFullscreenPrompt ||
      submitModalOpen
    ) {
      return;
    }

    const onShortcut = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (e.key === 'ArrowRight' && currentIndex < questions.length - 1) {
        e.preventDefault();
        goToQuestion(currentIndex + 1);
        return;
      }
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        e.preventDefault();
        goToQuestion(currentIndex - 1);
        return;
      }
      if (e.key.toLowerCase() === 'f' && currentQuestion) {
        e.preventDefault();
        toggleFlag(currentQuestion.id);
        return;
      }
      if (currentQuestion?.type === 'pg') {
        const upper = e.key.toUpperCase();
        if (currentQuestion.options.some((o) => o.label === upper)) {
          e.preventDefault();
          selectPgOption(currentQuestion.id, upper);
        }
      }
    };

    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  });

  const currentAnswer = currentQuestion
    ? answers[currentQuestion.id] ?? {
        selectedOptionLabel: null,
        essayAnswer: '',
        isFlagged: false,
      }
    : null;

  const renderNumberGrid = () => {
    const filteredList = questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => {
        const st = answers[q.id];
        if (gridFilter === 'unanswered') return !isQuestionAnswered(q, st);
        if (gridFilter === 'flagged') return Boolean(st?.isFlagged);
        return true;
      });

    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="font-headline text-[14px] font-semibold text-light-on-surface">
            Daftar Nomor Soal
          </span>
          <span className="font-mono text-[12px] text-slate-muted tabular-nums">
            {stats.answered}/{questions.length} terjawab
          </span>
        </div>

        {/* Filter cepat nomor soal */}
        <div className="grid grid-cols-3 gap-1 rounded border border-light-outline bg-light-surface p-1 text-[11px] font-medium">
          {[
            { id: 'all' as const, label: `Semua (${questions.length})` },
            { id: 'unanswered' as const, label: `Kosong (${stats.unanswered})` },
            { id: 'flagged' as const, label: `Ragu (${stats.flagged})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGridFilter(tab.id)}
              className={cn(
                'rounded px-2 py-1 tabular-nums transition-colors duration-state-change',
                gridFilter === tab.id
                  ? 'bg-white text-royal-blue shadow-sm'
                  : 'text-slate-muted hover:text-light-on-surface'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filteredList.length === 0 ? (
          <div className="rounded border border-light-outline bg-light-surface py-5 text-center text-[12px] text-slate-muted">
            {gridFilter === 'unanswered'
              ? 'Semua soal sudah terjawab.'
              : 'Tidak ada soal ditandai ragu-ragu.'}
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-2">
            {filteredList.map(({ q, idx }) => {
              const st = answers[q.id];
              const active = idx === currentIndex;
              const flagged = Boolean(st?.isFlagged);
              const answered = isQuestionAnswered(q, st);

              let styleClass =
                'border-light-outline bg-white text-light-on-surface hover:bg-light-surface-variant';
              if (active) {
                styleClass = 'border-royal-blue bg-royal-blue text-white';
              } else if (flagged) {
                styleClass = 'border-amber/40 bg-soft-amber text-on-soft-amber';
              } else if (answered) {
                styleClass = 'border-emerald/30 bg-soft-emerald text-on-soft-emerald';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => goToQuestion(idx)}
                  className={cn(
                    'flex h-11 items-center justify-center rounded border font-mono text-[13px] font-medium tabular-nums transition-colors duration-state-change',
                    styleClass
                  )}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        )}

        {/* Legend */}
        <div className="grid grid-cols-2 gap-2 border-t border-light-outline pt-3 text-[12px] text-slate-muted">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-royal-blue" />
            <span>Aktif</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm border border-emerald/40 bg-soft-emerald" />
            <span>Terjawab</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm border border-amber/40 bg-soft-amber" />
            <span>Ragu-ragu</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm border border-light-outline-strong bg-white" />
            <span>Kosong</span>
          </div>
        </div>

        {/* Kertas Coretan Lipat (Lokal, tidak dikirim ke server) */}
        <div className="border-t border-light-outline pt-3">
          <button
            type="button"
            onClick={() => setScratchpadOpen((v) => !v)}
            className="flex w-full items-center justify-between text-[12px] font-medium text-light-on-surface-variant hover:text-light-on-surface"
          >
            <span className="inline-flex items-center gap-1.5">
              <NotebookPen className="h-3.5 w-3.5 text-slate-muted" strokeWidth={1.5} />
              <span>Kertas Coretan (Lokal)</span>
            </span>
            <span className="font-mono text-[11px] text-slate-muted">
              {scratchpadOpen ? 'Tutup' : 'Buka'}
            </span>
          </button>
          {scratchpadOpen && (
            <textarea
              rows={4}
              value={scratchpadText}
              onChange={(e) => updateScratchpad(e.target.value)}
              placeholder="Catatan hitungan sementara (hanya tersimpan di browser Anda, tidak dinilai)..."
              className="mt-2 w-full rounded border border-light-outline bg-light-surface p-2.5 font-mono text-[12px] leading-relaxed text-light-on-surface placeholder:text-slate-muted focus:border-royal-blue focus:outline-none"
            />
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            setSubmitModalOpen(true);
          }}
          className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded bg-light-on-surface px-4 text-[13px] font-medium text-white hover:bg-slate-800 transition-colors duration-state-change"
        >
          <Send className="h-4 w-4" strokeWidth={1.5} />
          <span>Selesai &amp; Kumpulkan</span>
        </button>
      </div>
    );
  };

  if (sessionStatus === 'session_replaced') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-light-surface p-4">
        <div className="max-w-md rounded-md border border-light-outline bg-light-surface-card p-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-soft-amber text-on-soft-amber">
            <AlertTriangle className="h-5 w-5" strokeWidth={1.5} />
          </div>
          <h1 className="mt-4 font-headline text-[18px] font-semibold text-light-on-surface">
            Sesi Dipindahkan ke Perangkat Lain
          </h1>
          <p className="mt-2 text-[14px] text-slate-muted">
            Sistem mendeteksi akun Anda melanjutkan ujian pada perangkat atau tab
            baru. Sesi pada jendela ini dihentikan demi keamanan satu perangkat aktif.
          </p>
          <button
            type="button"
            onClick={() => router.push('/student/dashboard')}
            className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded bg-royal-blue px-4 text-[14px] font-medium text-white hover:bg-royal-blue-hover"
          >
            Kembali ke Beranda
          </button>
        </div>
      </div>
    );
  }

  const progressPct =
    questions.length > 0
      ? Math.round((stats.answered / questions.length) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-light-surface flex flex-col">
      {/* Print Block Message (only visible if user forces Print during active CBT) */}
      <div className="hidden print:block p-10 text-center text-[15px] font-medium text-slate-800">
        Pencetakan soal ujian tidak diizinkan selama sesi CBT berlangsung.
      </div>

      {/* Top CBT Header */}
      <header className="cbt-no-print sticky top-0 z-30 border-b border-light-outline bg-light-surface-card">
        <div className="mx-auto flex h-14 sm:h-16 max-w-6xl items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="truncate font-headline text-[14px] sm:text-[16px] font-semibold text-light-on-surface">
              {attempt.examTitle}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-[12px]">
              {saveStatus === 'offline' || !isOnline ? (
                <span className="inline-flex items-center gap-1 text-amber font-medium">
                  <CloudOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                  <span className="sm:hidden">Offline</span>
                  <span className="hidden sm:inline">Disimpan lokal (offline)</span>
                </span>
              ) : saveStatus === 'saving' ? (
                <span className="text-slate-muted">Menyimpan...</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald font-medium">
                  <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="sm:hidden">Tersimpan</span>
                  <span className="hidden sm:inline">Tersimpan otomatis</span>
                </span>
              )}

              <span className="text-slate-300">·</span>
              <span
                className={cn(
                  'font-mono tabular-nums',
                  strikeCount > 0 ? 'text-rose font-medium' : 'text-slate-muted'
                )}
              >
                Strike {strikeCount}/{maxStrikes}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <div
              className={cn(
                'inline-flex h-9 sm:h-10 items-center gap-1.5 sm:gap-2 rounded border px-2 sm:px-3 font-mono text-[13px] sm:text-[14px] font-medium tabular-nums',
                remainingSeconds <= 300
                  ? 'border-rose/30 bg-soft-rose text-on-soft-rose'
                  : 'border-light-outline bg-light-surface text-light-on-surface'
              )}
            >
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" strokeWidth={1.5} />
              <span>{formatCountdown(remainingSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka daftar nomor soal"
              className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded border border-light-outline bg-light-surface-card px-2.5 sm:px-3 text-[12px] sm:text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant lg:hidden"
            >
              <LayoutGrid className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span className="tabular-nums">
                {currentIndex + 1}/{questions.length}
              </span>
            </button>
          </div>
        </div>

        {/* Thin Progress Bar */}
        <div className="h-[3px] w-full bg-light-surface-variant">
          <div
            className="h-full bg-royal-blue transition-[width] duration-200 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Live Proctor Broadcast Banner */}
        {announcement && (
          <div className="border-t border-royal-blue/20 bg-soft-blue px-3 sm:px-4 py-2 text-[12px] text-on-soft-blue">
            <div className="mx-auto flex max-w-6xl items-start gap-2">
              <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <div className="min-w-0 leading-snug">
                <span className="font-medium">Pengumuman Pengawas: </span>
                <span>{announcement}</span>
              </div>
            </div>
          </div>
        )}

        {/* Offline Resilience Banner */}
        {(!isOnline || saveStatus === 'offline') && (
          <div className="border-t border-amber/30 bg-soft-amber px-3 sm:px-4 py-2 text-center text-[12px] font-medium text-on-soft-amber">
            Koneksi internet terputus. Jawaban Anda tetap aman tersimpan di perangkat
            dan akan disinkronkan otomatis saat jaringan pulih tanpa memicu pelanggaran.
          </div>
        )}
      </header>

      {/* Workspace Content */}
      <main className="cbt-no-print mx-auto grid w-full max-w-6xl flex-1 gap-6 px-3 py-4 pb-24 sm:px-6 sm:py-6 lg:grid-cols-12 lg:pb-6">
        {/* Question Area */}
        <section className="min-w-0 lg:col-span-8 flex flex-col gap-4">
          {currentQuestion && currentAnswer && (
            <div className="relative overflow-hidden rounded-md border border-light-outline bg-light-surface-card p-4 sm:p-6 flex flex-col gap-4 sm:gap-5">
              {/* Subtle Diagonal NIM Watermark (anti-leak deterrent) */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-0 flex flex-wrap items-center justify-around gap-16 opacity-[0.035] -rotate-12 overflow-hidden"
              >
                {Array.from({ length: 6 }).map((_, idx) => (
                  <span
                    key={idx}
                    className="font-mono text-[16px] font-semibold tracking-widest text-slate-900"
                  >
                    NIM {attempt.studentIdentityNumber}
                  </span>
                ))}
              </div>
              {/* Question Meta Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-soft-blue px-2.5 py-1 font-mono text-[12px] font-medium text-on-soft-blue tabular-nums">
                    Soal {currentIndex + 1} dari {questions.length}
                  </span>
                  <span className="rounded bg-light-surface-variant px-2.5 py-1 text-[12px] font-medium text-light-on-surface-variant">
                    {currentQuestion.topicName}
                  </span>
                  <span className="font-mono text-[12px] text-slate-muted tabular-nums">
                    Bobot {currentQuestion.weight} poin
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFlag(currentQuestion.id)}
                  className={cn(
                    'inline-flex min-h-[36px] items-center gap-1.5 rounded border px-3 py-1 text-[12px] font-medium transition-colors duration-state-change',
                    currentAnswer.isFlagged
                      ? 'border-amber/40 bg-soft-amber text-on-soft-amber'
                      : 'border-light-outline bg-light-surface text-light-on-surface-variant hover:bg-light-surface-variant'
                  )}
                >
                  <Flag className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{currentAnswer.isFlagged ? 'Ditandai Ragu-ragu' : 'Ragu-ragu'}</span>
                </button>
              </div>

              {/* ATURAN TATA LETAK MUTLAK: Gambar rumus tampil paling atas sebelum teks narasi */}
              {currentQuestion.imagePath && (
                <FormulaImage
                  src={currentQuestion.imagePath}
                  alt={`Rumus matematika soal nomor ${currentIndex + 1}`}
                />
              )}

              {/* Question Narrative (Anti-select) */}
              <div className="cbt-protected whitespace-pre-line text-[15px] sm:text-[16px] leading-[1.65] text-light-on-surface">
                {currentQuestion.questionText}
              </div>

              {/* Answer Input Area */}
              {currentQuestion.type === 'pg' ? (
                <div className="cbt-protected flex flex-col gap-2.5 pt-1">
                  {currentQuestion.options.map((opt) => {
                    const selected =
                      currentAnswer.selectedOptionLabel === opt.label;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() =>
                          selectPgOption(currentQuestion.id, opt.label)
                        }
                        className={cn(
                          'flex min-h-[48px] w-full items-start gap-3 rounded border p-3.5 text-left transition-colors duration-state-change',
                          selected
                            ? 'border-royal-blue bg-soft-blue/70 text-light-on-surface'
                            : 'border-light-outline bg-white text-light-on-surface hover:bg-light-surface'
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-[12px] font-semibold',
                            selected
                              ? 'bg-royal-blue text-white'
                              : 'border border-light-outline-strong bg-light-surface text-light-on-surface-variant'
                          )}
                        >
                          {opt.label}
                        </span>
                        <span className="pt-0.5 text-[14px] sm:text-[15px] leading-snug">
                          {opt.optionText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="relative flex flex-col gap-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`essay-${currentQuestion.id}`}
                      className="text-[13px] font-medium text-light-on-surface-variant"
                    >
                      Uraian Jawaban Essay (Tuliskan langkah penyelesaian secara lengkap)
                    </label>
                    <span className="font-mono text-[11px] text-slate-muted tabular-nums">
                      {currentAnswer.essayAnswer.length} karakter
                    </span>
                  </div>

                  {/* Quick Math Symbol Toolbar */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-1 rounded border border-light-outline bg-light-surface p-2 sm:p-1.5">
                    <span className="px-1 text-[11px] font-medium text-slate-muted">
                      Simbol:
                    </span>
                    {MATH_SYMBOLS.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => insertMathSymbol(sym)}
                        title={`Sisipkan ${sym}`}
                        className="flex h-9 min-w-[36px] sm:h-7 sm:min-w-[28px] items-center justify-center rounded border border-light-outline bg-white px-2 sm:px-1.5 font-mono text-[14px] sm:text-[13px] text-light-on-surface hover:border-royal-blue hover:text-royal-blue transition-colors duration-state-change"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>

                  <textarea
                    ref={essayTextareaRef}
                    id={`essay-${currentQuestion.id}`}
                    rows={7}
                    value={currentAnswer.essayAnswer}
                    onChange={(e) =>
                      updateEssayText(currentQuestion.id, e.target.value)
                    }
                    placeholder="Ketik langkah perhitungan dan kesimpulan akhir Anda di sini..."
                    className="w-full rounded border border-light-outline-strong bg-white p-3.5 font-body text-[14px] leading-relaxed text-light-on-surface placeholder:text-slate-muted focus:border-royal-blue focus:outline-none focus:ring-2 focus:ring-royal-blue/20"
                  />
                </div>
              )}

              {/* Prev / Next Controls (Desktop inline inside card) */}
              <div className="relative mt-2 hidden lg:flex items-center justify-between gap-3 border-t border-light-outline pt-4">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => goToQuestion(currentIndex - 1)}
                  className="inline-flex h-11 items-center gap-1.5 rounded border border-light-outline bg-light-surface-card px-4 text-[14px] font-medium text-light-on-surface hover:bg-light-surface-variant disabled:opacity-40 transition-colors duration-state-change"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
                  <span>Sebelumnya</span>
                </button>

                <div className="flex items-center gap-2 text-[11px] text-slate-muted">
                  {currentQuestion.type === 'pg' && (
                    <span className="inline-flex items-center gap-1">
                      <kbd className="rounded border border-light-outline bg-light-surface px-1.5 py-0.5 font-mono text-[10px]">
                        A–E
                      </kbd>
                      pilih
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-light-outline bg-light-surface px-1.5 py-0.5 font-mono text-[10px]">
                      ←
                    </kbd>
                    <kbd className="rounded border border-light-outline bg-light-surface px-1.5 py-0.5 font-mono text-[10px]">
                      →
                    </kbd>
                    pindah
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-light-outline bg-light-surface px-1.5 py-0.5 font-mono text-[10px]">
                      F
                    </kbd>
                    ragu
                  </span>
                </div>

                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToQuestion(currentIndex + 1)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded bg-royal-blue px-5 py-2 text-[14px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
                  >
                    <span>Selanjutnya</span>
                    <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSubmitModalOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded bg-emerald px-5 py-2 text-[14px] font-medium text-white hover:opacity-95 transition-colors duration-state-change"
                  >
                    <Send className="h-4 w-4" strokeWidth={1.5} />
                    <span>Selesai &amp; Kumpulkan</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Desktop Question Number Sidebar */}
        <aside className="hidden lg:col-span-4 lg:block">
          <div className="sticky top-24 rounded-md border border-light-outline bg-light-surface-card p-5">
            {renderNumberGrid()}
          </div>
        </aside>
      </main>

      {/* Mobile / Tablet Sticky Bottom Prev-Next Bar */}
      <div className="cbt-no-print fixed bottom-0 inset-x-0 z-30 border-t border-light-outline bg-light-surface-card/95 backdrop-blur px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] lg:hidden">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => goToQuestion(currentIndex - 1)}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded border border-light-outline bg-light-surface-card px-3 text-[13px] sm:text-[14px] font-medium text-light-on-surface hover:bg-light-surface-variant disabled:opacity-40 transition-colors duration-state-change"
          >
            <ChevronLeft className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>Sebelumnya</span>
          </button>

          {currentIndex < questions.length - 1 ? (
            <button
              type="button"
              onClick={() => goToQuestion(currentIndex + 1)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded bg-royal-blue px-3 text-[13px] sm:text-[14px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
            >
              <span>Selanjutnya</span>
              <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSubmitModalOpen(true)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded bg-emerald px-3 text-[13px] sm:text-[14px] font-medium text-white hover:opacity-95 transition-colors duration-state-change"
            >
              <Send className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>Kumpulkan</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Number Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex justify-end lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[88vw] max-w-sm flex-col bg-light-surface-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-lg sm:p-5">
            <div className="mb-4 flex items-center justify-between border-b border-light-outline pb-3">
              <span className="font-headline text-[15px] font-semibold">
                Navigasi Soal
              </span>
              <button
                type="button"
                aria-label="Tutup navigasi soal"
                onClick={() => setDrawerOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded hover:bg-light-surface-variant"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderNumberGrid()}</div>
          </div>
        </div>
      )}

      {/* LAYAR 5: Modal Peringatan Anti-Curang (Strike Meter) */}
      {warningModal?.open && sessionStatus === 'in_progress' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-md border border-light-outline bg-light-surface-card p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-soft-rose text-on-soft-rose">
                <ShieldAlert className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                  Peringatan Pelanggaran Sesi
                </h2>
                <p className="font-mono text-[12px] font-medium text-rose tabular-nums">
                  Strike {warningModal.strike} dari {warningModal.max} batas maksimal
                </p>
              </div>
            </div>

            {/* Visual Strike Meter */}
            <div className="mt-4 flex gap-2">
              {Array.from({ length: warningModal.max }).map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    'h-2 flex-1 rounded-full',
                    i < warningModal.strike ? 'bg-rose' : 'bg-light-surface-variant'
                  )}
                />
              ))}
            </div>

            <div className="mt-4 rounded border border-rose/25 bg-soft-rose/50 p-3.5 text-[13px] text-light-on-surface">
              <div className="font-medium text-on-soft-rose">
                Aktivitas terdeteksi:
              </div>
              <div className="mt-0.5">
                {VIOLATION_LABELS[warningModal.type] ??
                  'Perpindahan fokus layar ujian terdeteksi'}
              </div>
            </div>

            <p className="mt-3 text-[13px] leading-relaxed text-slate-muted">
              Apabila jumlah pelanggaran mencapai{' '}
              <span className="font-semibold text-light-on-surface tabular-nums">
                {warningModal.max} kali
              </span>
              , sesi ujian Anda akan otomatis{' '}
              {attempt.violationAction === 'force_submit'
                ? 'dikumpulkan saat itu juga'
                : 'terkunci dan memerlukan pembukaan kunci oleh Dosen Pengawas'}
              .
            </p>

            <button
              type="button"
              onClick={async () => {
                const isDesktop =
                  !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) &&
                  Boolean(document.documentElement?.requestFullscreen);
                lastViolationAtRef.current = 0;
                if (isDesktop && !document.fullscreenElement) {
                  await document.documentElement
                    .requestFullscreen()
                    .then(() => setNeedsFullscreenPrompt(false))
                    .catch(() => setNeedsFullscreenPrompt(true));
                }
                setWarningModal(null);
              }}
              className="mt-5 inline-flex h-11 w-full items-center justify-center rounded bg-royal-blue px-4 text-[14px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
            >
              Kembali ke Ruang Ujian (Layar Penuh)
            </button>
          </div>
        </div>
      )}

      {/* Gate Layar Penuh Desktop (jika masuk via Lanjutkan Ujian atau keluar tanpa modal) */}
      {needsFullscreenPrompt &&
        !warningModal?.open &&
        sessionStatus === 'in_progress' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4">
            <div className="w-full max-w-md rounded-md border border-light-outline bg-light-surface-card p-6 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-soft-blue text-royal-blue">
                <ShieldAlert className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <h2 className="mt-4 font-headline text-[18px] font-semibold text-light-on-surface">
                Aktifkan Mode Layar Penuh
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-slate-muted">
                Ujian pada perangkat desktop wajib dikerjakan dalam mode layar
                penuh (Fullscreen). Klik tombol di bawah untuk melanjutkan.
              </p>
              <button
                type="button"
                onClick={async () => {
                  lastViolationAtRef.current = 0;
                  await document.documentElement
                    ?.requestFullscreen?.()
                    .then(() => setNeedsFullscreenPrompt(false))
                    .catch(() => undefined);
                }}
                className="mt-5 inline-flex h-11 w-full items-center justify-center rounded bg-royal-blue px-4 text-[14px] font-medium text-white hover:bg-royal-blue-hover transition-colors duration-state-change"
              >
                Masuk Layar Penuh
              </button>
            </div>
          </div>
        )}

      {/* LAYAR 5B: Overlay Sesi Terkunci (Auto-unlock via live heartbeat polling) */}
      {sessionStatus === 'locked' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-3 sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-md border border-light-outline bg-light-surface-card p-5 sm:p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-soft-rose text-on-soft-rose">
              <Lock className="h-6 w-6" strokeWidth={1.5} />
            </div>
            <h2 className="mt-4 font-headline text-[20px] font-semibold text-light-on-surface">
              Sesi Ujian Terkunci Otomatis
            </h2>
            <p className="mt-1 font-mono text-[12px] font-medium text-rose tabular-nums">
              Batas pelanggaran tercapai ({strikeCount}/{maxStrikes} Strike)
            </p>
            <p className="mt-3 text-[14px] leading-relaxed text-slate-muted">
              Seluruh jawaban terakhir Anda telah tersimpan aman. Silakan hubungi
              Dosen Pengawas untuk verifikasi dan pembukaan kunci sesi. Layar ini
              akan terbuka otomatis begitu pengawas menyetujui.
            </p>

            <div className="mt-4 rounded bg-light-surface p-3 font-mono text-[13px] text-light-on-surface tabular-nums">
              Sisa waktu server: {formatCountdown(remainingSeconds)}
            </div>

            <button
              type="button"
              onClick={() => router.push('/student/dashboard')}
              className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded border border-light-outline bg-light-surface-card px-4 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant"
            >
              Kembali ke Beranda Mahasiswa
            </button>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {submitModalOpen && sessionStatus === 'in_progress' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-md border border-light-outline bg-light-surface-card p-5 sm:p-6">
            <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
              Konfirmasi Pengumpulan Ujian
            </h2>
            <p className="mt-1.5 text-[13px] text-slate-muted">
              Periksa ringkasan pengerjaan Anda sebelum mengumpulkan secara permanen.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded border border-light-outline bg-light-surface p-2.5 sm:p-3 text-center">
                <div className="text-[11px] text-slate-muted">Terjawab</div>
                <div className="mt-0.5 font-headline text-[18px] font-semibold text-emerald tabular-nums">
                  {stats.answered}
                </div>
              </div>
              <div className="rounded border border-light-outline bg-light-surface p-2.5 sm:p-3 text-center">
                <div className="text-[11px] text-slate-muted">Kosong</div>
                <div className="mt-0.5 font-headline text-[18px] font-semibold text-rose tabular-nums">
                  {stats.unanswered}
                </div>
              </div>
              <div className="rounded border border-light-outline bg-light-surface p-2.5 sm:p-3 text-center">
                <div className="text-[11px] text-slate-muted">Ragu-ragu</div>
                <div className="mt-0.5 font-headline text-[18px] font-semibold text-amber tabular-nums">
                  {stats.flagged}
                </div>
              </div>
            </div>

            {stats.unanswered > 0 && (
              <div className="mt-3 rounded border border-amber/30 bg-soft-amber px-3 py-2 text-[12px] text-on-soft-amber">
                Masih terdapat {stats.unanswered} soal yang belum terisi jawaban.
              </div>
            )}

            {submitError && (
              <div className="mt-3 rounded border border-rose/30 bg-soft-rose px-3 py-2 text-[12px] text-on-soft-rose">
                {submitError}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setSubmitModalOpen(false)}
                className="inline-flex min-h-[44px] w-full sm:flex-1 items-center justify-center rounded border border-light-outline bg-light-surface-card px-4 text-[13px] font-medium text-light-on-surface hover:bg-light-surface-variant"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="inline-flex min-h-[44px] w-full sm:flex-1 items-center justify-center rounded bg-royal-blue px-4 text-[13px] font-medium text-white hover:bg-royal-blue-hover disabled:opacity-60"
              >
                {submitting ? 'Mengumpulkan...' : 'Ya, Kumpulkan'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className="cbt-no-print fixed bottom-20 lg:bottom-5 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-md border border-light-outline bg-light-on-surface px-4 py-2.5 text-center text-[13px] font-medium text-white shadow-md"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
