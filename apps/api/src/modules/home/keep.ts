// 外から取った答えを、しばらく覚えておく所。画面がいくつ開いていても、外へは、時々しか尋ねない。
// 取れない時は、少し前の答えで代える。同じ物を同時に頼まれても、尋ねるのは 1 度だけ。
import { z } from "zod";

export type KeepTimes = {
  /** 覚えた答えを、そのまま出す長さ */
  freshMs: number;
  /** 取れなかった時に、前の答えで代える長さ。これより古い答えは、出さない */
  staleMs: number;
  /** 取れなかった後、次に尋ねるまで空ける長さ（相手が止まっている時に、何度も尋ねない） */
  retryAfterMs: number;
};

type Kept<T> = { value: T | null; at: number; failedAt: number; loading: Promise<T | null> | null };

/** `now` は、試験で代える。 */
export function createKeeper(now: () => number = Date.now) {
  const kept = new Map<string, Kept<unknown>>();
  /** `id` の答え。覚えていれば、それを。無ければ `load` で取る。取れず、代える物も無ければ null。 */
  return function cached<T>(
    id: string,
    times: KeepTimes,
    load: () => Promise<T>,
  ): Promise<T | null> {
    const entry = (kept.get(id) ?? { value: null, at: 0, failedAt: 0, loading: null }) as Kept<T>;
    kept.set(id, entry);
    const fallback = () =>
      entry.value !== null && now() - entry.at < times.staleMs ? entry.value : null;
    if (entry.value !== null && now() - entry.at < times.freshMs) {
      return Promise.resolve(entry.value);
    }
    if (entry.failedAt !== 0 && now() - entry.failedAt < times.retryAfterMs) {
      return Promise.resolve(fallback());
    }
    entry.loading ??= load()
      .then((value) => {
        entry.value = value;
        entry.at = now();
        entry.failedAt = 0;
        return value;
      })
      .catch((error: unknown) => {
        // 形の違う返事（zod）は、長い説明になるので、何が起きたかだけを残す
        const why =
          error instanceof z.ZodError
            ? "返事の形が違う"
            : error instanceof Error
              ? error.message
              : String(error);
        console.warn(`home: ${id} を取れなかった（${why}）`);
        entry.failedAt = now();
        return fallback();
      })
      .finally(() => {
        entry.loading = null;
      });
    return entry.loading;
  };
}
