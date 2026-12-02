import { expect, test } from "bun:test";
import type { Camera, Device } from "@comu/shared";
import { roomPlanOf } from "./room-plan";

const device = (id: string): Device => ({
  id,
  name: id,
  roomId: "room",
  autoAnswer: false,
  dimAfterSeconds: 60,
  dimBrightness: 10,
  lastSeenAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
});
const camera = (id: string, available: boolean): Camera => ({
  id,
  name: id,
  roomId: "room",
  entityId: `camera.${id}`,
  available,
  panTilt: false,
  panTiltHome: false,
  createdAt: "2026-12-01T00:00:00.000Z",
});
const plan = (
  devices: Device[],
  cameras: Camera[],
  online: string[],
  more: { selfDeviceId?: string; talking?: string[]; lost?: boolean } = {},
) =>
  roomPlanOf({
    devices,
    cameras,
    selfDeviceId: more.selfDeviceId,
    presenceOf: (id) => (online.includes(id) ? "online" : "offline"),
    activityOf: (id) => (more.talking?.includes(id) ? "talking" : null),
    lost: more.lost ?? false,
  });

test("呼べるタブレットが 1 台だけなら、その「呼ぶ」が主役。部屋ごと呼ぶ所は、出さない", () => {
  const got = plan([device("a"), device("b")], [camera("c", true)], ["b"]);
  expect(got.primaryTablet).toBe("b");
  expect(got.roomCall).toBe(false);
  expect(got.primaryCamera).toBeUndefined();
  expect(got.lampTablet).toBe("b");
  expect(got.lampCamera).toBeUndefined();
});

test("呼べるタブレットが何台もあれば、部屋ごと呼ぶのが主役で、どの「呼ぶ」も主役にしない。灯りは、最初の 1 台だけ", () => {
  const got = plan([device("a"), device("b")], [], ["a", "b"]);
  expect(got.roomCall).toBe(true);
  expect(got.primaryTablet).toBeUndefined();
  expect(got.lampTablet).toBe("a");
});

test("通話の途中のタブレットと、この画面のタブレットは、呼べる数に入れない", () => {
  const got = plan([device("a"), device("b"), device("c")], [], ["a", "b", "c"], {
    selfDeviceId: "c",
    talking: ["a"],
  });
  expect(got.roomCall).toBe(false);
  expect(got.primaryTablet).toBe("b");
});

test("この画面のタブレットは、先頭に並べる。ほかは、元の順のまま", () => {
  const got = plan([device("a"), device("b"), device("c")], [], [], { selfDeviceId: "b" });
  expect(got.tablets.map((tablet) => tablet.device.id)).toEqual(["b", "a", "c"]);
  expect(got.tablets[0]?.state).toEqual({ kind: "self" });
});

test("タブレットの無い部屋では、映せる最初のカメラの「映す」が主役。タブレットがあれば、カメラは主役にしない", () => {
  const cameras = [camera("x", false), camera("y", true), camera("z", true)];
  const only = plan([], cameras, []);
  expect(only.primaryCamera).toBe("y");
  expect(only.lampCamera).toBe("y");
  // つながらないタブレットしか無い部屋: 主役は無い。灯りは、映せるカメラ
  const withTablet = plan([device("a")], cameras, []);
  expect(withTablet.primaryCamera).toBeUndefined();
  expect(withTablet.primaryTablet).toBeUndefined();
  expect(withTablet.lampCamera).toBe("y");
});

test("サーバーと切れている間は、どれも主役にしない（古い「呼べる」を信じない）", () => {
  const got = plan([device("a")], [], ["a"], { lost: true });
  expect(got.primaryTablet).toBeUndefined();
  expect(got.tablets[0]?.state).toEqual({ kind: "unknown" });
});
