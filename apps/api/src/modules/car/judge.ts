// 車があるかの決め方。DB にも HA にも触らない、数だけの計算（試験しやすいように分けてある）。
import type { CarLabel, CarState } from "@comu/shared";

/** どの見本とも、これより似ていなければ「分からない」（カメラが動いた・覆われた・真っ暗）。 */
export const UNKNOWN_BELOW = 0.5;
/** 「ある」と「ない」の近さの差が、これより小さければ、決めない（前の様子のまま）。 */
export const TIE_WITHIN = 0.01;
/** 同じ答えが、これだけ続いたら、様子を変える（1 枚だけの見間違いで、変えない）。 */
export const CONFIRMATIONS = 2;
/** 絵を取れないのが、これだけ続いたら「分からない」にする。 */
export const FAILURES_TO_UNKNOWN = 3;

export type JudgeReference = {
  label: CarLabel;
  embedding: ArrayLike<number>;
  modelName: string;
};

/** 1 枚の絵だけで決めた答えと、見本との近さ（その種類の見本が無ければ null）。 */
export type Verdict = { state: CarState; homeScore: number | null; awayScore: number | null };

/** 2 つのベクトルの cos（どちらも長さ 1 に直してあるので、内積）。長さの違う物は、比べられない（null）。 */
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number | null {
  if (a.length !== b.length || a.length === 0) return null;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] ?? 0) * (b[i] ?? 0);
  return Number.isFinite(sum) ? sum : null;
}

/**
 * いまの絵の特徴を、見本と比べて決める。
 * - 見本は、いまのモデルで取った物だけを使う（モデルが違うと、ベクトルを比べられない）。
 * - 「ある」「ない」のどちらかの見本が無ければ、分からない。
 * - いちばん近い見本でも `UNKNOWN_BELOW` より遠ければ、分からない。
 * - 差が `TIE_WITHIN` より小さければ、前の様子（`previous`）のまま。それ以外は、近い方。
 */
export function judge(input: {
  embedding: ArrayLike<number>;
  modelName: string | null;
  references: readonly JudgeReference[];
  previous: CarState;
}): Verdict {
  const best = (label: CarLabel): number | null => {
    let max: number | null = null;
    for (const reference of input.references) {
      if (reference.label !== label || reference.modelName !== input.modelName) continue;
      const score = cosine(input.embedding, reference.embedding);
      if (score !== null && (max === null || score > max)) max = score;
    }
    return max;
  };
  const homeScore = best("home");
  const awayScore = best("away");
  if (homeScore === null || awayScore === null) return { state: "unknown", homeScore, awayScore };
  if (Math.max(homeScore, awayScore) < UNKNOWN_BELOW) {
    return { state: "unknown", homeScore, awayScore };
  }
  if (Math.abs(homeScore - awayScore) < TIE_WITHIN) {
    return { state: input.previous, homeScore, awayScore };
  }
  return { state: homeScore > awayScore ? "home" : "away", homeScore, awayScore };
}

/** 様子の進み具合（car_watch に残す）。 */
export type Progress = {
  state: CarState;
  /** いまの様子になった時（unknown の間は null） */
  stateSince: Date | null;
  /** いまの様子と違う答えが続いている時の、その答えと数 */
  pendingState: CarState | null;
  pendingCount: number;
  /** 絵を取れないのが、続いている数 */
  failCount: number;
};

export const INITIAL_PROGRESS: Progress = {
  state: "unknown",
  stateSince: null,
  pendingState: null,
  pendingCount: 0,
  failCount: 0,
};

/** 1 枚の答えを受けて、進める。いまと違う答えが `CONFIRMATIONS` 回続いた時だけ、様子が変わる。 */
export function advance(progress: Progress, verdict: CarState, at: Date): Progress {
  if (verdict === progress.state) {
    return { ...progress, pendingState: null, pendingCount: 0, failCount: 0 };
  }
  const count = progress.pendingState === verdict ? progress.pendingCount + 1 : 1;
  if (count < CONFIRMATIONS) {
    return { ...progress, pendingState: verdict, pendingCount: count, failCount: 0 };
  }
  return {
    state: verdict,
    stateSince: verdict === "unknown" ? null : at,
    pendingState: null,
    pendingCount: 0,
    failCount: 0,
  };
}

/** 絵を取れなかった・特徴を取れなかった。`FAILURES_TO_UNKNOWN` 回続いたら、分からないにする。 */
export function fail(progress: Progress): Progress {
  const failCount = progress.failCount + 1;
  if (failCount < FAILURES_TO_UNKNOWN || progress.state === "unknown") {
    return { ...progress, failCount };
  }
  return { ...INITIAL_PROGRESS, failCount };
}
