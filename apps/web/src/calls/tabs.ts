// 同じブラウザの、ほかのタブとの連絡。通話を「どのタブが持っているか」を確かめるために使う。
//
// 画面を開いた時に、サーバーでは入ったままなのに、この画面がつないでいない通話が見つかることがある。
//   読み込み直す前の自分がかけた通話 → 持ち主がいないので、切る
//   ほかのタブがいま話している通話   → 触らない
// 見分けるために、このタブが入った通話の id を sessionStorage（タブごと）に覚え、
// ほかのタブには BroadcastChannel で「持っているか」を尋ねる。
const STORAGE_KEY = "comu.calls.mine";
const CHANNEL = "comu.calls";
/** ほかのタブの答えを待つ長さ。 */
const ANSWER_WAIT_MS = 400;
const KEPT = 10;

export type TabClaims = {
  /** このタブが、その通話に入った（かけた・出た）。 */
  record: (callId: string) => void;
  forget: (callId: string) => void;
  /** このタブ（読み込み直す前も含む）が入った通話か。 */
  isMine: (callId: string) => boolean;
  /** ほかのタブが、その通話をいま持っているか。 */
  heldElsewhere: (callId: string) => Promise<boolean>;
  /** ほかのタブに尋ねられたら、`holds` で答える。返る関数で、やめる。 */
  serve: (holds: (callId: string) => boolean) => () => void;
};

type Message = { type: "who-holds"; callId: string; ask: string } | { type: "held"; ask: string };

function readMine(): string[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeMine(ids: string[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(ids.slice(-KEPT)));
  } catch {
    // 保存先が使えないブラウザでは、覚えない（読み込み直したあとの片付けは、サーバーに任せる）
  }
}

export function createTabClaims(): TabClaims {
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
  /** 尋ねている途中の問い（`ask`）と、答えが来た時に呼ぶ関数。 */
  const waiting = new Map<string, () => void>();
  let holds: (callId: string) => boolean = () => false;

  if (channel) {
    channel.onmessage = (event: MessageEvent<Message>) => {
      const message = event.data;
      if (message.type === "held") waiting.get(message.ask)?.();
      else if (message.type === "who-holds" && holds(message.callId)) {
        channel.postMessage({ type: "held", ask: message.ask } satisfies Message);
      }
    };
  }

  return {
    record: (callId) => {
      const ids = readMine().filter((id) => id !== callId);
      writeMine([...ids, callId]);
    },
    forget: (callId) => {
      const ids = readMine();
      if (ids.includes(callId)) writeMine(ids.filter((id) => id !== callId));
    },
    isMine: (callId) => readMine().includes(callId),
    heldElsewhere: (callId) => {
      if (!channel) return Promise.resolve(false);
      const ask = crypto.randomUUID();
      return new Promise<boolean>((resolve) => {
        const timer = window.setTimeout(() => {
          waiting.delete(ask);
          resolve(false);
        }, ANSWER_WAIT_MS);
        waiting.set(ask, () => {
          window.clearTimeout(timer);
          waiting.delete(ask);
          resolve(true);
        });
        channel.postMessage({ type: "who-holds", callId, ask } satisfies Message);
      });
    },
    serve: (next) => {
      holds = next;
      return () => {
        if (holds === next) holds = () => false;
      };
    },
  };
}
