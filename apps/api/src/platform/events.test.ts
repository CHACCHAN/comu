import { expect, spyOn, test } from "bun:test";
import { events } from "./events";

test("emit は、聞いている側が終わるまで待ち、やめた側には届けない", async () => {
  const seen: string[] = [];
  const off = events.on("device.deleted", async ({ deviceId }) => {
    await Bun.sleep(5);
    seen.push(deviceId);
  });

  await events.emit("device.deleted", { deviceId: "a" });
  off();
  await events.emit("device.deleted", { deviceId: "b" });

  expect(seen).toEqual(["a"]);
});

test("聞く側が失敗しても、知らせた側は失敗せず、ほかの聞く側にも届く", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  let reached = false;
  const offs = [
    events.on("rooms.changed", () => {
      throw new Error("boom");
    }),
    events.on("rooms.changed", () => {
      reached = true;
    }),
  ];

  await events.emit("rooms.changed", {});

  expect(reached).toBe(true);
  expect(log).toHaveBeenCalledTimes(1);
  for (const off of offs) off();
  log.mockRestore();
});
