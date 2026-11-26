import { RedisClient } from "bun";
import { env } from "./env";

export const redis = new RedisClient(env.REDIS_URL);

export async function isRedisReachable(): Promise<boolean> {
  try {
    return (await redis.ping()) === "PONG";
  } catch {
    return false;
  }
}
