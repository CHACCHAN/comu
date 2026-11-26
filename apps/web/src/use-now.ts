import { useEffect, useState } from "react";

/** いまの時刻（ms）。`intervalMs` ごとに描き直す。残り時間の表示に使う。 */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
