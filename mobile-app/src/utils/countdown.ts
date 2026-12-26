/**
 * Server-driven preparation countdown helpers.
 * Uses backend `estimatedReadyAt` and `serverTime` so refreshing or reopening
 * the app never resets the timer and device clock skew does not distort it.
 */

export function computeServerClockOffsetMs(
  serverTimeIso?: string | null,
  clientNowMs: number = Date.now(),
): number {
  if (!serverTimeIso) return 0;
  const serverMs = new Date(serverTimeIso).getTime();
  if (Number.isNaN(serverMs)) return 0;
  return serverMs - clientNowMs;
}

export function computeRemainingPrepMs(
  estimatedReadyAtIso?: string | null,
  serverOffsetMs: number = 0,
  clientNowMs: number = Date.now(),
): number | null {
  if (!estimatedReadyAtIso) return null;
  const deadlineMs = new Date(estimatedReadyAtIso).getTime();
  if (Number.isNaN(deadlineMs)) return null;
  const effectiveNowMs = clientNowMs + serverOffsetMs;
  return deadlineMs - effectiveNowMs;
}

export function formatPrepCountdown(remainingMs: number | null): {
  text: string;
  isOverdue: boolean;
} {
  if (remainingMs === null) {
    return { text: "Timer pending", isOverdue: false };
  }

  if (remainingMs <= 0) {
    const overdueSeconds = Math.floor(Math.abs(remainingMs) / 1000);
    const overdueMins = Math.floor(overdueSeconds / 60);
    const overdueSecs = overdueSeconds % 60;
    if (overdueMins > 0) {
      return { text: `Overdue by ${overdueMins}m ${overdueSecs}s`, isOverdue: true };
    }
    return { text: "Due now", isOverdue: true };
  }

  const totalSeconds = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const paddedSecs = String(secs).padStart(2, "0");

  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return { text: `${hrs}h ${remMins}m left`, isOverdue: false };
  }

  return { text: `${mins}m ${paddedSecs}s left`, isOverdue: false };
}
