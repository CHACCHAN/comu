const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** 端末が最後に api を呼んだ時刻を、「さっき」「3 時間前」のような言葉にする。 */
export function lastSeenText(lastSeenAt: string | null, now: number = Date.now()): string {
  if (lastSeenAt === null) return "まだ使われていません";
  return `${ago(Date.parse(lastSeenAt), now)}つながりました`;
}

function ago(then: number, now: number): string {
  const elapsed = now - then;
  // 端末の時計が少し進んでいても「さっき」にする
  if (elapsed < 2 * MINUTE) return "さっき";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} 分前に`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} 時間前に`;
  // 1 日より前は、暦の日付で数える（おとといを「昨日」と言わない）
  const days = Math.round((startOfDay(now) - startOfDay(then)) / DAY);
  if (days <= 1) return "昨日";
  if (days < 30) return `${days} 日前に`;
  if (days < 365) return `${Math.floor(days / 30)} か月前に`;
  return "1 年以上前に";
}

function startOfDay(time: number): number {
  return new Date(time).setHours(0, 0, 0, 0);
}

/** 残りの秒数を「9 分 12 秒」のようにする。 */
export function remainingText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(s / 60);
  const rest = s % 60;
  return minutes > 0 ? `${minutes} 分 ${rest} 秒` : `${rest} 秒`;
}
