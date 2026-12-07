"use client";

import { useEffect, useState } from "react";

export function HoldCountdown({ expiresAt, onExpire }: { expiresAt: string | null; onExpire?: () => void }) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => {
      const next = Math.max(0, Date.parse(expiresAt) - Date.now());
      setRemaining(next);
      if (next === 0) onExpire?.();
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, onExpire]);

  const minutes = Math.floor(remaining / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);
  return <p role="timer" aria-live="polite"><strong>Hold remaining:</strong> {minutes}:{seconds.toString().padStart(2, "0")}</p>;
}
