'use client';

import { useEffect, useState } from 'react';
import { formatCountdown } from '@/lib/utils';

export function LiveCountdownText({
  initialSeconds,
}: {
  initialSeconds: number;
}) {
  const [seconds, setSeconds] = useState(initialSeconds);

  useEffect(() => {
    setSeconds(initialSeconds);
  }, [initialSeconds]);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setInterval(() => {
      setSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [seconds > 0]);

  return <span className="tabular-nums">{formatCountdown(seconds)}</span>;
}
