// P2P地震情報（https://www.p2pquake.net/）の WebSocket に、つなぎ続ける口。タブレット（端末トークンの画面）だけが使う。
// - 届いた物（JSON）は、そのまま `onMessage` に渡す。何を知らせにするかは、呼んだ側が決める（`@comu/shared` の `toAlert`）
// - 切れたら、間を空けてつなぎ直す。続けて失敗するたびに、間を倍にする（上限まで）。
//   P2P地震情報は、同じ IP からは 2 本までと書いている。家のタブレットが多いと、3 台目からは断られる。
//   断られたタブレットは、ほかのタブレットが受けた物を、api から受ける。断られ続けても、向こうを叩きすぎないように、上限を長くしてある
// - 何も届かないまま 10 分過ぎたら、つなぎ直す（切れたのに気づけていない時のため）

/** WebSocket のうち、ここで使う分（試験で、作り物に代える）。 */
export type QuakeSocket = {
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  close: () => void;
};

/** 切れた後、つなぎ直すまでの長さ（続けて失敗するたびに倍。上限まで）。 */
export const QUAKE_RETRY_MS = { first: 2_000, max: 5 * 60_000 } as const;
/** 何も届かないまま、この長さが過ぎたら、つなぎ直す。P2P地震情報は、ほぼ毎分、何かを流す。 */
export const QUAKE_SILENCE_MS = 10 * 60_000;

export type QuakeFeed = {
  /** つなぎ始める。もうつないでいれば、何もしない。 */
  open(): void;
  /** やめる。もうやめていれば、何もしない。 */
  close(): void;
  /** つなごうとしている（つないでいる）か。 */
  readonly isOpen: boolean;
};

export function createQuakeFeed(options: {
  url: string;
  onMessage: (raw: unknown) => void;
  connect?: (url: string) => QuakeSocket;
  /** つなぎ直すまでの長さ（試験で、短くする） */
  retryMs?: { first: number; max: number };
  silenceMs?: number;
}): QuakeFeed {
  const connect = options.connect ?? ((url) => new WebSocket(url) as unknown as QuakeSocket);
  const retry = options.retryMs ?? QUAKE_RETRY_MS;
  const silenceMs = options.silenceMs ?? QUAKE_SILENCE_MS;
  let wanted = false;
  let socket: QuakeSocket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let retryMs = retry.first;

  function clearTimers(): void {
    if (retryTimer !== null) clearTimeout(retryTimer);
    if (silenceTimer !== null) clearTimeout(silenceTimer);
    retryTimer = null;
    silenceTimer = null;
  }

  function drop(current: QuakeSocket): void {
    current.onopen = current.onmessage = current.onclose = current.onerror = null;
    try {
      current.close();
    } catch {
      // もう閉じている
    }
    if (socket === current) socket = null;
  }

  function retryLater(): void {
    if (!wanted || retryTimer !== null) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      dial();
    }, retryMs);
    retryMs = Math.min(retryMs * 2, retry.max);
  }

  function watchSilence(current: QuakeSocket): void {
    if (silenceTimer !== null) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      drop(current);
      dial();
    }, silenceMs);
  }

  function dial(): void {
    if (!wanted || socket !== null) return;
    let current: QuakeSocket;
    try {
      current = connect(options.url);
    } catch {
      retryLater();
      return;
    }
    socket = current;
    watchSilence(current);
    current.onmessage = (event) => {
      // 何かが届いたら、つながっている（断る相手は、開いてすぐ閉じるので、開いただけでは、間を戻さない）
      retryMs = retry.first;
      watchSilence(current);
      if (typeof event.data !== "string") return;
      let raw: unknown;
      try {
        raw = JSON.parse(event.data);
      } catch {
        return; // JSON でない物は、捨てる
      }
      options.onMessage(raw);
    };
    const lost = () => {
      drop(current);
      if (silenceTimer !== null) clearTimeout(silenceTimer);
      silenceTimer = null;
      retryLater();
    };
    current.onclose = lost;
    current.onerror = lost;
  }

  return {
    open(): void {
      if (wanted) return;
      wanted = true;
      retryMs = retry.first;
      dial();
    },
    close(): void {
      wanted = false;
      clearTimers();
      if (socket !== null) drop(socket);
    },
    get isOpen(): boolean {
      return wanted;
    },
  };
}
