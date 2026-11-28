// 在席（どの端末・どの人がつながっているか）を Redis に置く。api が何台あっても、同じものを見る。
//
//   realtime:presence:online          → ハッシュ { 相手 → 開いている WebSocket の数（全部の api の合計） }
//   realtime:presence:instances       → 整列集合 { api（インスタンス）の id → 最後に「生きている」と書いた時 }
//   realtime:presence:instance:<id>   → ハッシュ { 相手 → その api で開いている数 }
//   realtime:revoked:<端末の id>      → 消された端末の印（期限つき。消される前にもらった切符を断るため）
//
// 「相手」は、端末（タブレット）なら端末の id そのまま、人（ログインした利用者）なら `user:<利用者の id>`
// （`userEntry`）。人は、スマホとパソコンなど、いくつも画面を開くので、数の合計で「1 つでも開いているか」を見る。
//
// 合計が 0 → 1 以上になったら「つながった」、0 になったら「切れた」。数を変えるのと、それを知らせる
// （PUBLISH）のを Lua で 1 回にまとめるので、知らせの順は、起きた順と同じになる。「切れた」を受け取るのも、
// 数を 0 にした 1 回だけ（api が何台あっても、`device.offline` は 1 度）。Lua が「切れた」として返すのは、
// 端末だけ（人には、最後につながった時を残さない）。
//
// api が落ちると、その api の分は誰も減らせない。だから api は「生きている」と書き続け、
// 書かなくなった api の分は、ほかの api が掃く（`sweepDeadInstances`）。
// 時刻は Redis の時計（TIME）で比べる。api どうしの時計がずれていても困らない。
// 鍵を名前から組み立てて読むので、Redis Cluster では使えない（comu の Redis は 1 台）。
import { redis } from "../../platform/redis";

const ONLINE_KEY = "realtime:presence:online";
const INSTANCES_KEY = "realtime:presence:instances";
const INSTANCE_KEY_PREFIX = "realtime:presence:instance:";
const REVOKED_KEY_PREFIX = "realtime:revoked:";
/** 在席の中で、人（利用者）を表す名前の頭。Lua（`announce`）も、この頭で見分ける。 */
const USER_ENTRY_PREFIX = "user:";

/** 在席の中での、人（利用者）の名前。端末は、端末の id をそのまま使う。 */
export function userEntry(userId: string): string {
  return USER_ENTRY_PREFIX + userId;
}

// どの Lua も、KEYS[1] = 合計、KEYS[2] = api の一覧、ARGV[1] = 知らせる先、ARGV[2] = api ごとの鍵の頭
const PRELUDE = `
local offline = {}
local function is_user(id)
  return string.sub(id, 1, 5) == 'user:'
end
local function announce(id, online)
  local message
  if is_user(id) then
    message = { type = 'userPresence', userId = string.sub(id, 6), online = online }
  else
    message = { type = 'presence', deviceId = id, online = online }
  end
  redis.call('PUBLISH', ARGV[1], cjson.encode({ kind = 'send', message = message }))
end
local function adjust(id, delta)
  if delta == 0 then return end
  local total = redis.call('HINCRBY', KEYS[1], id, delta)
  if total <= 0 then
    redis.call('HDEL', KEYS[1], id)
    if total - delta > 0 then
      announce(id, false)
      if not is_user(id) then offline[#offline + 1] = id end
    end
  elseif total == delta then
    announce(id, true)
  end
end
local function now()
  local t = redis.call('TIME')
  return t[1] * 1000 + math.floor(t[2] / 1000)
end
`;

// 「この api では、いまこれだけ開いている」を丸ごと渡し、前に書いた分との差だけ合計を動かす。
// 掃かれた後でも、Redis が空になった後でも、次の 1 回で元に戻る。
// KEYS[3] = この api の鍵、ARGV[3] = api の id、ARGV[4] = 消された印の頭、ARGV[5] = alive か release、
// ARGV[6..] = 相手（端末の id か `user:<id>`）と数の組
const SYNC_SCRIPT = `${PRELUDE}
local wanted, revoked = {}, {}
for i = 6, #ARGV, 2 do
  if redis.call('EXISTS', ARGV[4] .. ARGV[i]) == 1 then
    revoked[#revoked + 1] = ARGV[i]
  else
    wanted[ARGV[i]] = tonumber(ARGV[i + 1])
  end
end
local current = redis.call('HGETALL', KEYS[3])
local had = {}
for i = 1, #current, 2 do
  had[current[i]] = true
  adjust(current[i], (wanted[current[i]] or 0) - tonumber(current[i + 1]))
end
redis.call('DEL', KEYS[3])
for i = 6, #ARGV, 2 do
  local id = ARGV[i]
  if wanted[id] then
    if not had[id] then adjust(id, wanted[id]) end
    if ARGV[5] == 'alive' then redis.call('HSET', KEYS[3], id, wanted[id]) end
  end
end
if ARGV[5] == 'alive' then
  redis.call('ZADD', KEYS[2], now(), ARGV[3])
else
  redis.call('ZREM', KEYS[2], ARGV[3])
end
return { offline, revoked }
`;

// ARGV[3] = 「生きている」と書かなくなってから、落ちたと見なすまでの長さ（ms）
const SWEEP_SCRIPT = `${PRELUDE}
for _, instance in ipairs(redis.call('ZRANGEBYSCORE', KEYS[2], '-inf', now() - tonumber(ARGV[3]))) do
  local entries = redis.call('HGETALL', ARGV[2] .. instance)
  for i = 1, #entries, 2 do adjust(entries[i], -tonumber(entries[i + 1])) end
  redis.call('DEL', ARGV[2] .. instance)
  redis.call('ZREM', KEYS[2], instance)
end
return offline
`;

// KEYS[3] = 消された印、ARGV[3] = 端末の id、ARGV[4] = 印を残す長さ（ms）
const REVOKE_SCRIPT = `${PRELUDE}
redis.call('SET', KEYS[3], '1', 'PX', ARGV[4])
for _, instance in ipairs(redis.call('ZRANGE', KEYS[2], 0, -1)) do
  redis.call('HDEL', ARGV[2] .. instance, ARGV[3])
end
if redis.call('HDEL', KEYS[1], ARGV[3]) == 1 then announce(ARGV[3], false) end
redis.call('PUBLISH', ARGV[1], cjson.encode({ kind = 'revoke', deviceId = ARGV[3] }))
return 1
`;

export type SyncResult = {
  /** この 1 回で、最後の接続が切れた端末。 */
  offline: string[];
  /** 消された端末なので、在席に入れなかったもの。その WebSocket は閉じる。 */
  revoked: string[];
};

/**
 * この api で開いている数（相手 → 数。相手は、端末の id か `userEntry(利用者の id)`）を書き、「生きている」ことも書く。
 * `release` を付けると、この api の分を全部外して、api の一覧からも抜ける（止まる時）。
 */
export async function syncInstance(input: {
  instanceId: string;
  channel: string;
  counts: ReadonlyMap<string, number>;
  release?: boolean;
}): Promise<SyncResult> {
  const [offline, revoked]: [string[], string[]] = await redis.send("EVAL", [
    SYNC_SCRIPT,
    "3",
    ONLINE_KEY,
    INSTANCES_KEY,
    INSTANCE_KEY_PREFIX + input.instanceId,
    input.channel,
    INSTANCE_KEY_PREFIX,
    input.instanceId,
    REVOKED_KEY_PREFIX,
    input.release ? "release" : "alive",
    ...[...input.counts].flatMap(([entry, count]) => [entry, String(count)]),
  ]);
  return { offline, revoked };
}

/**
 * `staleAfterMs` より長く「生きている」と書いていない api の分を外す。
 * 返るのは、それで最後の接続が切れた端末。同時に何台が掃いても、受け取るのは 1 台だけ。
 */
export async function sweepDeadInstances(input: {
  channel: string;
  staleAfterMs: number;
}): Promise<string[]> {
  return await redis.send("EVAL", [
    SWEEP_SCRIPT,
    "2",
    ONLINE_KEY,
    INSTANCES_KEY,
    input.channel,
    INSTANCE_KEY_PREFIX,
    String(input.staleAfterMs),
  ]);
}

/**
 * 消された端末を在席から外し、全部の api に「この端末の WebSocket を閉じる」と知らせる。
 * 印が残っている間（`ttlMs`）は、その端末を在席に入れない。
 */
export async function revokeDevice(input: {
  deviceId: string;
  channel: string;
  ttlMs: number;
}): Promise<void> {
  await redis.send("EVAL", [
    REVOKE_SCRIPT,
    "3",
    ONLINE_KEY,
    INSTANCES_KEY,
    REVOKED_KEY_PREFIX + input.deviceId,
    input.channel,
    INSTANCE_KEY_PREFIX,
    input.deviceId,
    String(input.ttlMs),
  ]);
}

/** いまつながっている端末と人（全部の api の合計）。 */
export async function onlineNow(): Promise<{ deviceIds: string[]; userIds: string[] }> {
  const deviceIds: string[] = [];
  const userIds: string[] = [];
  for (const entry of await redis.hkeys(ONLINE_KEY)) {
    if (entry.startsWith(USER_ENTRY_PREFIX)) userIds.push(entry.slice(USER_ENTRY_PREFIX.length));
    else deviceIds.push(entry);
  }
  return { deviceIds, userIds };
}

/** いまつながっている端末（タブレット）。 */
export async function onlineDeviceIds(): Promise<string[]> {
  return (await onlineNow()).deviceIds;
}

/** いま画面を開いている人（ログインした利用者）。 */
export async function onlineUserIds(): Promise<string[]> {
  return (await onlineNow()).userIds;
}
