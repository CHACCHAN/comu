const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** 曜日の字。`Date#getDay()` の順。 */
export const WEEKDAYS = "日月火水木金土";

const NEVER_SEEN = "まだ使われていません";

/** 端末が最後につながっていた時刻を、「さっきつながりました」「3 時間前につながりました」のような言葉にする。 */
export function lastSeenText(lastSeenAt: string | null, now: number = Date.now()): string {
  if (lastSeenAt === null) return NEVER_SEEN;
  const when = ago(Date.parse(lastSeenAt), now);
  // 「3 時間前に」「昨日」「さっき」
  return `${when}${when.endsWith("前") ? "に" : ""}つながりました`;
}

/** いまつながっていない端末について、いつからかを「3 時間前から、つながっていません」のように言う。 */
export function offlineSinceText(lastSeenAt: string | null, now: number = Date.now()): string {
  if (lastSeenAt === null) return NEVER_SEEN;
  return `${ago(Date.parse(lastSeenAt), now)}から、つながっていません`;
}

/** 「さっき」「3 時間前」「昨日」のような、前の時を言う言葉。 */
export function agoText(then: number, now: number = Date.now()): string {
  return ago(then, now);
}

function ago(then: number, now: number): string {
  const elapsed = now - then;
  // 端末の時計が少し進んでいても「さっき」にする
  if (elapsed < 2 * MINUTE) return "さっき";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} 分前`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} 時間前`;
  // 1 日より前は、暦の日付で数える（おとといを「昨日」と言わない）
  const days = Math.round((startOfDay(now) - startOfDay(then)) / DAY);
  if (days <= 1) return "昨日";
  if (days < 30) return `${days} 日前`;
  if (days < 365) return `${Math.floor(days / 30)} か月前`;
  return "1 年以上前";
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
