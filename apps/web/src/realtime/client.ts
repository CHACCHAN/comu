// 合図（WebSocket）の接続を保つ。React には頼らない（画面とのつなぎは RealtimeProvider）。
//
//   切符をもらう → つなぐ → `hello` が届いたら「つながった」
//   切れたら、間を空けてつなぎ直す（1 秒 → 2 → 5 → 10 秒。ブラウザが網に戻った時・タブが見えた時は、すぐ）
//   `ping` を送り続け、`pong` が返らなければ、切れたものとしてつなぎ直す
//   送り主がいなくなった（切符が 401・サーバーが 4403 で閉じた）ら、つなぎ直さずに知らせる
//
// 同時に開く WebSocket は 1 つだけ。`stop` のあとは、何も呼ばない。
import {
  REALTIME_CLOSE,
  REALTIME_PING_INTERVAL_SECONDS,
  type RealtimeClientMessage,
  type RealtimeServerMessage,
  realtimeServerMessageSchema,
} from "@comu/shared";

/** 接続の様子。`connecting` は最初の 1 回目、`reconnecting` は失敗したか切れたあと。 */
export type ConnectionState = "connecting" | "open" | "reconnecting";

/** `pong` 以外の、画面に渡すメッセージ。 */
export type RealtimeEvent = Exclude<RealtimeServerMessage, { type: "pong" }>;

export type SocketHandlers = {
  onMessage: (data: unknown) => void;
  onClose: (code: number) => void;
};

export type Socket = {
  send: (text: string) => void;
  /** こちらから閉じる。このあと、`SocketHandlers` は呼ばれない。 */
  close: () => void;
};

/** 動かす場所（ブラウザ）から借りるもの。試験では、作り物に差し替える。 */
export type RealtimeEnv = {
  openSocket: (url: string, handlers: SocketHandlers) => Socket;
  setTimeout: (run: () => void, ms: number) => unknown;
  clearTimeout: (timer: unknown) => void;
  /** 0 以上 1 未満の乱数。つなぎ直す間隔を、端末ごとに少しずらす。 */
  random: () => number;
  /** ブラウザが網に戻った時・タブが見えるようになった時に呼んでもらう。返る関数で、やめる。 */
  onWake: (listener: () => void) => () => void;
};

export type RealtimeOptions = {
  /** 切符をもらう。送り主がいない（401）なら null。届かない時は、例外を投げる。 */
  requestTicket: () => Promise<string | null>;
  socketUrl: (ticket: string) => string;
  onState: (state: ConnectionState) => void;
  onEvent: (event: RealtimeEvent) => void;
  /** 送り主がいなくなった。もうつなぎ直さないので、呼ぶ側が送り主を確かめ直す。 */
  onPrincipalGone: () => void;
  env?: RealtimeEnv;
};

/** つなぎ直すまでの間隔（ms）。失敗が続くほど長くする。 */
export const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000] as const;
/** 間隔を、この割合だけ前後にずらす（サーバーが戻った時に、全部の端末が同時に来ないように）。 */
const RETRY_JITTER = 0.25;
const PING_INTERVAL_MS = REALTIME_PING_INTERVAL_SECONDS * 1_000;
/** つなぎ始めてから `hello` が届くまで・`ping` を送ってから `pong` が届くまで、待つ長さ。 */
export const REPLY_TIMEOUT_MS = 10_000;

const PING = JSON.stringify({ type: "ping" } satisfies RealtimeClientMessage);

/** 接続を始める。返る関数を呼ぶと、止めて片付ける。 */
export function connectRealtime(options: RealtimeOptions): () => void {
  const env = options.env ?? browserEnv;

  let stopped = false;
  let state: ConnectionState = "connecting";
  let socket: Socket | null = null;
  /** `hello` が届いている（いまの `socket` が使える）。 */
  let live = false;
  /** 何回目の試みか。古い試みの返事（遅れて届いた切符・古い WebSocket の知らせ）を捨てるのに使う。 */
  let attempt = 0;
  /** `hello` が届かないまま続いた失敗の数。 */
  let failures = 0;
  let retryTimer: unknown = null;
  let pingTimer: unknown = null;
  /** 返事（`hello`・`pong`）を待つ期限。 */
  let replyTimer: unknown = null;

  const setState = (next: ConnectionState) => {
    if (state === next) return;
    state = next;
    options.onState(next);
  };

  const clearTimer = (timer: unknown) => {
    if (timer !== null) env.clearTimeout(timer);
  };

  const clearReply = () => {
    clearTimer(replyTimer);
    replyTimer = null;
  };

  /** いまの WebSocket と、それに付いたタイマーを捨てる。 */
  const discardSocket = () => {
    clearTimer(pingTimer);
    pingTimer = null;
    clearReply();
    live = false;
    socket?.close();
    socket = null;
  };

  /** 返事が期限までに来なければ、切れたものとしてつなぎ直す。 */
  const awaitReply = () => {
    if (replyTimer !== null) return;
    replyTimer = env.setTimeout(() => {
      replyTimer = null;
      // 返事を待っている途中の試み（切符の返事）も、ここで見限る
      attempt++;
      discardSocket();
      retry();
    }, REPLY_TIMEOUT_MS);
  };

  const sendPing = () => {
    socket?.send(PING);
    awaitReply();
  };

  const schedulePing = () => {
    pingTimer = env.setTimeout(() => {
      sendPing();
      schedulePing();
    }, PING_INTERVAL_MS);
  };

  /** 間を空けて、つなぎ直す。`soon` は、切符が切れていただけの時（1 回目だけ、待たずにやり直す）。 */
  const retry = (soon = false) => {
    setState("reconnecting");
    const base = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)] ?? 0;
    const delay =
      soon && failures === 0 ? 0 : base * (1 - RETRY_JITTER + env.random() * RETRY_JITTER * 2);
    failures++;
    retryTimer = env.setTimeout(() => {
      retryTimer = null;
      void open();
    }, delay);
  };

  /** 送り主がいなくなった。止めて、呼ぶ側に知らせる。 */
  const giveUp = () => {
    halt();
    setState("reconnecting");
    options.onPrincipalGone();
  };

  const handleMessage = (data: unknown) => {
    const message = parseMessage(data);
    if (message === null) return;
    if (message.type === "pong") {
      clearReply();
      return;
    }
    if (message.type === "hello") {
      clearReply();
      failures = 0;
      if (!live) {
        live = true;
        schedulePing();
      }
      setState("open");
    }
    options.onEvent(message);
  };

  const handleClose = (code: number) => {
    socket = null;
    discardSocket();
    if (code === REALTIME_CLOSE.revoked) giveUp();
    else retry(code === REALTIME_CLOSE.badTicket);
  };

  const open = async () => {
    const mine = ++attempt;
    const current = () => !stopped && mine === attempt;
    // 切符の返事が来ない・つながらない・`hello` が来ないまま、待ち続けない
    awaitReply();

    let ticket: string | null;
    try {
      ticket = await options.requestTicket();
    } catch {
      if (!current()) return;
      clearReply();
      retry();
      return;
    }
    if (!current()) return;
    if (ticket === null) {
      giveUp();
      return;
    }

    try {
      socket = env.openSocket(options.socketUrl(ticket), {
        onMessage: (data) => {
          if (current()) handleMessage(data);
        },
        onClose: (code) => {
          if (current()) handleClose(code);
        },
      });
    } catch {
      clearReply();
      retry();
    }
  };

  /** 網に戻った・タブが見えた。待っている途中ならすぐ試し、つながっているなら生きているか確かめる。 */
  const wake = () => {
    if (stopped) return;
    if (retryTimer !== null) {
      env.clearTimeout(retryTimer);
      retryTimer = null;
      void open();
    } else if (live) {
      sendPing();
    }
  };

  const stopListening = env.onWake(wake);

  /** 全部止める。途中の試みの返事は、`attempt` が進むので捨てられる。 */
  function halt() {
    stopped = true;
    attempt++;
    clearTimer(retryTimer);
    retryTimer = null;
    discardSocket();
    stopListening();
  }

  void open();

  return halt;
}

function parseMessage(data: unknown): RealtimeServerMessage | null {
  if (typeof data !== "string") return null;
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return null;
  }
  const parsed = realtimeServerMessageSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

const browserEnv: RealtimeEnv = {
  openSocket: (url, handlers) => {
    const ws = new WebSocket(url);
    ws.onmessage = (event) => handlers.onMessage(event.data);
    ws.onclose = (event) => handlers.onClose(event.code);
    return {
      send: (text) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(text);
      },
      close: () => {
        ws.onmessage = null;
        ws.onclose = null;
        ws.close();
      },
    };
  },
  setTimeout: (run, ms) => window.setTimeout(run, ms),
  clearTimeout: (timer) => window.clearTimeout(timer as number),
  random: Math.random,
  onWake: (listener) => {
    const onVisible = () => {
      if (document.visibilityState === "visible") listener();
    };
    window.addEventListener("online", listener);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", listener);
      document.removeEventListener("visibilitychange", onVisible);
    };
  },
};
