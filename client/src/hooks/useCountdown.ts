import { useEffect, useState } from 'react';

/** Seconds left until `deadline` (epoch ms), re-rendering a few times a second. */
export function useCountdown(deadline: number | null, intervalMs = 250) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadline === null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [deadline, intervalMs]);

  if (deadline === null) return null;
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
