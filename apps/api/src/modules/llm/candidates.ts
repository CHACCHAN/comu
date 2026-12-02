// 候補をいくつか、同時に頼んで、使える物だけを集める（絵・配置の案で、同じ集め方をする）。
import { LlmError } from "./chat";

/**
 * `asks` を同時に頼み、返事を `parse` に通して、使える物だけを、頼んだ順に返す。同じ物（`keyOf` が同じ）は、1 つにする。
 * 1 つも使えなければ、`LlmError`: 全部が失敗していた時は、最初の失敗の訳。使えない返事だけだった時は `none`。
 */
export async function collect<T>(
  asks: Array<Promise<string>>,
  parse: (reply: string) => T | null,
  keyOf: (item: T) => string,
  none: LlmError,
): Promise<T[]> {
  const results = await Promise.allSettled(asks);
  const items: T[] = [];
  const seen = new Set<string>();
  let failure: LlmError | undefined;
  for (const result of results) {
    if (result.status === "rejected") {
      if (!(result.reason instanceof LlmError)) throw result.reason;
      failure ??= result.reason;
      continue;
    }
    const item = parse(result.value);
    if (item === null) continue;
    const key = keyOf(item);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  if (items.length > 0) return items;
  if (failure !== undefined && results.every((result) => result.status === "rejected")) {
    throw failure;
  }
  throw none;
}
