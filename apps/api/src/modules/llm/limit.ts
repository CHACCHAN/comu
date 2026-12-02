// 頼む回数の上限（絵・配置の案を合わせて）。頼むたびに LLM の費用がかかるので、家じゅうで、1 時間ごとに数える（Redis。時計の「何時台」ごとの鍵）。
import { redis } from "../../platform/redis";

const HOUR_MS = 3_600_000;

/**
 * 1 回分を数えて、まだ頼んでよいか（この 1 時間に `limit` 回まで）を返す。
 * 断った分も数える（上限を越えた後に、押し続けても、次の時間までは頼めない）。
 */
export async function takeTurn(limit: number, now: number = Date.now()): Promise<boolean> {
  const key = `llm:requests:${Math.floor(now / HOUR_MS)}`;
  const count = await redis.incr(key);
  // 鍵は、その時間が過ぎれば要らない
  if (count === 1) await redis.expire(key, 2 * 3600);
  return count <= limit;
}
