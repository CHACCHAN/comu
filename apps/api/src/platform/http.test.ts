import { expect, test } from "bun:test";
import { Hono } from "hono";
import { allowSlowReply } from "./http";

test("allowSlowReply を呼んだ頼みは、何も流れなくても、サーバーに切られない", async () => {
  // Bun のサーバーは、何も流れない頼みを切る（ここでは、いちばん短い設定。Bun は、4 秒刻みで切る）
  const app = new Hono()
    .get("/slow", async (c) => {
      allowSlowReply(c, 60);
      await Bun.sleep(5000);
      return c.text("late");
    })
    .get("/cut", async (c) => {
      await Bun.sleep(5000);
      return c.text("late");
    });
  const server = Bun.serve({ port: 0, idleTimeout: 1, fetch: app.fetch });
  try {
    const [slow, cut] = await Promise.allSettled([
      fetch(new URL("/slow", server.url)),
      fetch(new URL("/cut", server.url)),
    ]);
    expect(slow.status).toBe("fulfilled");
    if (slow.status === "fulfilled") expect(await slow.value.text()).toBe("late");
    // 呼ばない頼みは、途中で切られる（この試験が、切る設定で動いている事の確かめ）
    expect(cut.status).toBe("rejected");
  } finally {
    await server.stop(true);
  }
}, 20_000);

test("サーバーを通さない時（app.request）は、何もしない", async () => {
  const app = new Hono().get("/", (c) => {
    allowSlowReply(c, 60);
    return c.text("ok");
  });
  expect(await (await app.request("/")).text()).toBe("ok");
});
