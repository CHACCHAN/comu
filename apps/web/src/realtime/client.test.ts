// 合図の接続（client.ts）の、つなぎ直しの決まりを確かめる。
// WebSocket・タイマー・乱数は作り物に差し替える（本物のサーバーを相手にした確認は e2e/realtime.spec.ts）。
import { expect, test } from "bun:test";
import { REALTIME_CLOSE } from "@comu/shared";
import {
  type ConnectionState,
  connectRealtime,
  type RealtimeEvent,
  type SocketHandlers,
} from "./client";

const DEVICE = "7f1d2c3b-5a6e-4f70-8a91-b2c3d4e5f601";
const HELLO = JSON.stringify({ type: "hello", onlineDeviceIds: [DEVICE] });
const PONG = JSON.stringify({ type: "pong" });
const PING = JSON.stringify({ type: "ping" });

type FakeSocket = { url: string; handlers: SocketHandlers; sent: string[]; closed: boolean };

type Ticket = (n: number) => Promise<string | null>;

/** 作り物の環境で接続を始める。時計は `advance` で進める。 */
function start(options: { random?: number; ticket?: Ticket } = {}) {
  let now = 0;
  let nextTimer = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  const sockets: FakeSocket[] = [];
  const states: ConnectionState[] = [];
  const events: RealtimeEvent[] = [];
  const log = { ticketRequests: 0, gone: 0 };
  let wake = () => {};
  let listening = false;
  /** 切符の返し方（n は何枚目か）。既定は、すぐに新しい切符を返す。途中で差し替えられる。 */
  const behavior = { ticket: options.ticket ?? ((n) => Promise.resolve(`ticket-${n}`)) };

  const stop = connectRealtime({
    requestTicket: () => behavior.ticket(++log.ticketRequests),
    socketUrl: (ticket) => `ws://test/ws?ticket=${ticket}`,
    onState: (state) => states.push(state),
    onEvent: (event) => events.push(event),
    onPrincipalGone: () => log.gone++,
    env: {
      openSocket: (url, handlers) => {
        const socket: FakeSocket = { url, handlers, sent: [], closed: false };
        sockets.push(socket);
        return {
          send: (text) => socket.sent.push(text),
          close: () => {
            socket.closed = true;
          },
        };
      },
      setTimeout: (run, ms) => {
        timers.set(++nextTimer, { at: now + ms, run });
        return nextTimer;
      },
      clearTimeout: (timer) => timers.delete(timer as number),
      random: () => options.random ?? 0.5,
      onWake: (listener) => {
        wake = listener;
        listening = true;
        return () => {
          listening = false;
        };
      },
    },
  });

  /** 待っている約束（切符の返事）を進める。 */
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };

  return {
    sockets,
    states,
    events,
    log,
    behavior,
    stop,
    settle,
    wake: () => wake(),
    isListening: () => listening,
    pendingTimers: () => timers.size,
    /** まだ閉じていない WebSocket の数。 */
    openSockets: () => sockets.filter((socket) => !socket.closed).length,
    last: () => sockets.at(-1) as FakeSocket,
    /** サーバーが閉じた（作り物の WebSocket は、閉じたあとは開いていない）。 */
    serverCloses: (socket: FakeSocket, code: number) => {
      socket.closed = true;
      socket.handlers.onClose(code);
    },
    /** 時計を進め、その間に期限が来たタイマーを、早い順に走らせる。 */
    advance: async (ms: number) => {
      const until = now + ms;
      for (;;) {
        const due = [...timers.entries()]
          .filter(([, timer]) => timer.at <= until)
          .sort(([, a], [, b]) => a.at - b.at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].run();
        await settle();
      }
      now = until;
    },
  };
}

test("切符をもらってつなぎ、hello が届いたら「つながった」になる", async () => {
  const t = start();
  await t.settle();
  expect(t.sockets.map((socket) => socket.url)).toEqual(["ws://test/ws?ticket=ticket-1"]);
  // WebSocket が開いただけでは、まだ「つながった」にしない
  expect(t.states).toEqual([]);

  t.last().handlers.onMessage(HELLO);
  expect(t.states).toEqual(["open"]);
  expect(t.events).toEqual([{ type: "hello", onlineDeviceIds: [DEVICE] }]);
});

test("読めないメッセージ・約束に無いメッセージは捨てる", async () => {
  const t = start();
  await t.settle();
  const socket = t.last();
  socket.handlers.onMessage(HELLO);

  socket.handlers.onMessage("{こわれた JSON");
  socket.handlers.onMessage(
    JSON.stringify({ type: "presence", deviceId: "uuid ではない", online: true }),
  );
  socket.handlers.onMessage(JSON.stringify({ type: "changed", topic: "weather" }));
  socket.handlers.onMessage(new ArrayBuffer(4));
  socket.handlers.onMessage(JSON.stringify({ type: "changed", topic: "rooms" }));
  socket.handlers.onMessage(JSON.stringify({ type: "presence", deviceId: DEVICE, online: false }));

  expect(t.events.slice(1)).toEqual([
    { type: "changed", topic: "rooms" },
    { type: "presence", deviceId: DEVICE, online: false },
  ]);
  expect(t.states).toEqual(["open"]);
});

test("ホームの画面が変わった合図と、地震の知らせを、受けて渡す。形の違う知らせは捨てる", async () => {
  const t = start();
  await t.settle();
  const socket = t.last();
  socket.handlers.onMessage(HELLO);

  const alert = {
    kind: "eew" as const,
    id: "e1",
    eventId: "20261128210000",
    cancelled: false,
    issuedAt: "2026-11-28T12:00:00.000Z",
    hypocenter: "千葉県東方沖",
    areas: [{ name: "千葉県北東部", scaleFrom: 45, scaleTo: 99, mine: true }],
  };
  socket.handlers.onMessage(JSON.stringify({ type: "changed", topic: "home" }));
  socket.handlers.onMessage(JSON.stringify({ type: "alert", alert }));
  // 知らない種類の知らせ（新しい api が足した物）は、古い画面では捨てる
  socket.handlers.onMessage(
    JSON.stringify({ type: "alert", alert: { kind: "tsunami", id: "t1" } }),
  );

  expect(t.events.slice(1)).toEqual([
    { type: "changed", topic: "home" },
    { type: "alert", alert },
  ]);
});

test("切れたら 1 秒 → 2 → 5 → 10 → 10 秒と間を空けてつなぎ直し、つながったら数え直す", async () => {
  const t = start();
  await t.settle();
  t.last().handlers.onMessage(HELLO);

  t.serverCloses(t.last(), 1006);
  expect(t.states).toEqual(["open", "reconnecting"]);

  for (const [index, delay] of [1_000, 2_000, 5_000, 10_000, 10_000].entries()) {
    await t.advance(delay - 1);
    expect(t.sockets.length).toBe(index + 1);
    await t.advance(1);
    expect(t.sockets.length).toBe(index + 2);
    expect(t.openSockets()).toBe(1);
    // つながらないまま、また切れる
    t.serverCloses(t.last(), 1006);
  }

  await t.advance(10_000);
  t.last().handlers.onMessage(HELLO);
  expect(t.states).toEqual(["open", "reconnecting", "open"]);
  // 1 度つながったので、次に切れた時は、また 1 秒から
  t.serverCloses(t.last(), 1006);
  const before = t.sockets.length;
  await t.advance(1_000);
  expect(t.sockets.length).toBe(before + 1);
});

test("間隔は、端末ごとに 25% まで前後にずらす", async () => {
  for (const [random, delay] of [
    [0, 750],
    [0.999, 1_250],
  ] as const) {
    const t = start({ random });
    await t.settle();
    t.serverCloses(t.last(), 1006);
    await t.advance(delay - 2);
    expect(t.sockets.length).toBe(1);
    await t.advance(2);
    expect(t.sockets.length).toBe(2);
  }
});

test("切符が届かない時も、間を空けてやり直す", async () => {
  const t = start({ ticket: () => Promise.reject(new Error("network")) });
  await t.settle();
  expect(t.states).toEqual(["reconnecting"]);
  expect(t.sockets.length).toBe(0);

  t.behavior.ticket = (n) => Promise.resolve(`ticket-${n}`);
  await t.advance(1_000);
  expect(t.sockets.map((socket) => socket.url)).toEqual(["ws://test/ws?ticket=ticket-2"]);
});

test("切符が使えなかった（4401）時は、1 回目だけ待たずに、新しい切符でつなぎ直す", async () => {
  const t = start();
  await t.settle();
  t.serverCloses(t.last(), REALTIME_CLOSE.badTicket);
  await t.advance(0);
  expect(t.sockets.map((socket) => socket.url)).toEqual([
    "ws://test/ws?ticket=ticket-1",
    "ws://test/ws?ticket=ticket-2",
  ]);

  // 続けて使えなければ、間を空ける（サーバーを叩き続けない）
  t.serverCloses(t.last(), REALTIME_CLOSE.badTicket);
  await t.advance(1_999);
  expect(t.sockets.length).toBe(2);
  await t.advance(1);
  expect(t.sockets.length).toBe(3);
});

test("送り主がいなくなった（4403）ら、知らせて、もうつなぎ直さない", async () => {
  const t = start();
  await t.settle();
  t.last().handlers.onMessage(HELLO);

  t.serverCloses(t.last(), REALTIME_CLOSE.revoked);
  expect(t.log.gone).toBe(1);
  expect(t.states).toEqual(["open", "reconnecting"]);

  await t.advance(60_000);
  t.wake();
  await t.settle();
  expect(t.sockets.length).toBe(1);
  expect(t.log.ticketRequests).toBe(1);
  expect(t.pendingTimers()).toBe(0);
  expect(t.isListening()).toBe(false);
});

test("切符をもらえない（401）時も、知らせて、もうつなぎ直さない", async () => {
  const t = start({ ticket: () => Promise.resolve(null) });
  await t.settle();
  expect(t.log.gone).toBe(1);

  await t.advance(60_000);
  expect(t.sockets.length).toBe(0);
  expect(t.log.ticketRequests).toBe(1);
  expect(t.pendingTimers()).toBe(0);
});

test("20 秒ごとに ping を送り、pong が返っている間は、つないだままにする", async () => {
  const t = start();
  await t.settle();
  const socket = t.last();
  socket.handlers.onMessage(HELLO);

  for (let round = 1; round <= 3; round++) {
    // 前の ping から 20 秒たつ直前までは、送らない（2 回目からは、返事を待った 9 秒のぶん短い）
    await t.advance(round === 1 ? 19_999 : 10_999);
    expect(socket.sent.length).toBe(round - 1);
    await t.advance(1);
    expect(socket.sent).toEqual(Array(round).fill(PING));
    // 期限（10 秒）の少し前に、返事が届く
    await t.advance(9_000);
    socket.handlers.onMessage(PONG);
  }
  await t.advance(5_000);
  expect(t.sockets.length).toBe(1);
  expect(socket.closed).toBe(false);
  expect(t.states).toEqual(["open"]);
});

test("pong が 10 秒返らなければ、切れたものとして、つなぎ直す", async () => {
  const t = start();
  await t.settle();
  const dead = t.last();
  dead.handlers.onMessage(HELLO);

  await t.advance(20_000 + 9_999);
  expect(dead.closed).toBe(false);
  await t.advance(1);
  expect(dead.closed).toBe(true);
  expect(t.states).toEqual(["open", "reconnecting"]);

  await t.advance(1_000);
  expect(t.sockets.length).toBe(2);
  expect(t.openSockets()).toBe(1);
  // 捨てた WebSocket から遅れて届いた物は、使わない
  dead.handlers.onMessage(HELLO);
  expect(t.states).toEqual(["open", "reconnecting"]);
});

test("つないでも hello が来なければ、10 秒で見限って、つなぎ直す", async () => {
  const t = start();
  await t.settle();
  const silent = t.last();
  await t.advance(10_000);
  expect(silent.closed).toBe(true);
  expect(t.states).toEqual(["reconnecting"]);
  await t.advance(1_000);
  expect(t.sockets.length).toBe(2);
});

test("切符の返事が来ないまま 10 秒たったら見限り、遅れて届いた切符は使わない", async () => {
  let late: (ticket: string) => void = () => {};
  const t = start({
    // 1 枚目だけ、返事が来ない
    ticket: (n) =>
      n === 1
        ? new Promise((resolve) => {
            late = resolve;
          })
        : Promise.resolve(`ticket-${n}`),
  });
  await t.advance(9_999);
  expect(t.states).toEqual([]);
  await t.advance(1);
  expect(t.states).toEqual(["reconnecting"]);

  await t.advance(1_000);
  expect(t.sockets.map((socket) => socket.url)).toEqual(["ws://test/ws?ticket=ticket-2"]);

  late("ticket-1");
  await t.settle();
  expect(t.sockets.length).toBe(1);
  expect(t.openSockets()).toBe(1);
});

test("待っている途中で網に戻った・タブが見えたら、すぐにつなぎ直す", async () => {
  const t = start();
  await t.settle();
  for (let i = 0; i < 4; i++) {
    t.serverCloses(t.last(), 1006);
    await t.advance(10_000);
  }
  t.serverCloses(t.last(), 1006);
  const before = t.sockets.length;
  // 次は 10 秒後のはず
  await t.advance(100);
  expect(t.sockets.length).toBe(before);

  t.wake();
  await t.settle();
  expect(t.sockets.length).toBe(before + 1);
  expect(t.openSockets()).toBe(1);
  // 取り消したタイマーで、もう 1 本つなぐことはない
  await t.advance(9_000);
  expect(t.sockets.length).toBe(before + 1);
});

test("つながっている時に網に戻った・タブが見えたら、生きているかをすぐ確かめる", async () => {
  const t = start();
  await t.settle();
  const socket = t.last();
  socket.handlers.onMessage(HELLO);

  t.wake();
  expect(socket.sent).toEqual([PING]);
  // 返事が無ければ、20 秒の順番を待たずに、10 秒でつなぎ直す
  await t.advance(10_000);
  expect(socket.closed).toBe(true);
  expect(t.states).toEqual(["open", "reconnecting"]);
});

test("止めたあとは、何もしない（WebSocket もタイマーも残さない）", async () => {
  const t = start();
  await t.settle();
  const socket = t.last();
  socket.handlers.onMessage(HELLO);

  t.stop();
  expect(socket.closed).toBe(true);
  expect(t.pendingTimers()).toBe(0);
  expect(t.isListening()).toBe(false);

  await t.advance(120_000);
  expect(t.sockets.length).toBe(1);
  expect(t.states).toEqual(["open"]);
  expect(socket.sent).toEqual([]);
});

test("切符を待っている間に止めたら、届いた切符ではつながない（StrictMode の 2 度がけ）", async () => {
  const t = start();
  t.stop();
  await t.settle();
  await t.advance(120_000);
  expect(t.sockets.length).toBe(0);
  expect(t.states).toEqual([]);
  expect(t.pendingTimers()).toBe(0);
});
