import { expect, test } from "bun:test";
import { createQuakeFeed, type QuakeSocket } from "./feed";

function fakeSockets() {
  const made: Array<QuakeSocket & { url: string; closed: boolean }> = [];
  const connect = (url: string) => {
    const socket = {
      url,
      closed: false,
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
      close() {
        this.closed = true;
      },
    } as QuakeSocket & { url: string; closed: boolean };
    made.push(socket);
    return socket;
  };
  return { made, connect };
}

const FAST = { first: 20, max: 80 };

test("つなぐと、届いた JSON を渡す。JSON でない物は、捨てる。やめると、閉じる", () => {
  const { made, connect } = fakeSockets();
  const got: unknown[] = [];
  const feed = createQuakeFeed({
    url: "ws://quake.test/ws",
    connect,
    onMessage: (raw) => got.push(raw),
  });
  expect(made).toHaveLength(0);

  feed.open();
  feed.open();
  expect(made.map((socket) => socket.url)).toEqual(["ws://quake.test/ws"]);
  expect(feed.isOpen).toBe(true);

  made[0]?.onmessage?.({ data: JSON.stringify({ code: 555 }) });
  made[0]?.onmessage?.({ data: "こわれた" });
  made[0]?.onmessage?.({ data: new Uint8Array([1]) });
  expect(got).toEqual([{ code: 555 }]);

  feed.close();
  expect(made[0]?.closed).toBe(true);
  expect(feed.isOpen).toBe(false);
  // やめた後に届いた物は、渡さない
  expect(made[0]?.onmessage).toBeNull();
});

test("切れたら、少し空けて、つなぎ直す。やめた後は、つなぎ直さない", async () => {
  const { made, connect } = fakeSockets();
  const feed = createQuakeFeed({ url: "ws://q", connect, onMessage: () => {}, retryMs: FAST });
  feed.open();
  made[0]?.onclose?.({});
  expect(made).toHaveLength(1);
  await Bun.sleep(40);
  expect(made).toHaveLength(2);

  made[1]?.onerror?.({});
  feed.close();
  await Bun.sleep(120);
  expect(made).toHaveLength(2);
});

test("断られ続けると、間を倍にしていく。何かが届いたら、初めの間に戻す", async () => {
  const { made, connect } = fakeSockets();
  const feed = createQuakeFeed({ url: "ws://q", connect, onMessage: () => {}, retryMs: FAST });
  feed.open();
  // 1 回目は 20ms 後、2 回目は 40ms 後、3 回目は 80ms 後（上限）
  made[0]?.onclose?.({});
  await Bun.sleep(30);
  expect(made).toHaveLength(2);
  made[1]?.onclose?.({});
  await Bun.sleep(25);
  expect(made).toHaveLength(2);
  await Bun.sleep(30);
  expect(made).toHaveLength(3);

  // 届いたら、間を戻す
  made[2]?.onmessage?.({ data: "{}" });
  made[2]?.onclose?.({});
  await Bun.sleep(30);
  expect(made).toHaveLength(4);
  feed.close();
});

test("何も届かないまま長く過ぎたら、つなぎ直す", async () => {
  const { made, connect } = fakeSockets();
  const feed = createQuakeFeed({ url: "ws://q", connect, onMessage: () => {}, silenceMs: 30 });
  feed.open();
  await Bun.sleep(45);
  expect(made).toHaveLength(2);
  expect(made[0]?.closed).toBe(true);
  feed.close();
});
