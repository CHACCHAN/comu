import { expect, test } from "bun:test";
import type { Camera, Device } from "@comu/shared";
import { roomStatusOf } from "./status";

const device = (id: string) => ({ id }) as Device;
const camera = (id: string) => ({ id }) as Camera;
const none = () => null;

test("通話している端末がある部屋は、ほかの様子より先に、していることを言う", () => {
  expect(
    roomStatusOf({
      devices: [device("a"), device("self")],
      cameras: [],
      presenceOf: () => "online",
      activityOf: (id) => (id === "a" ? "talking" : null),
      selfDeviceId: "self",
    }),
  ).toEqual({ kind: "activity", activity: "talking" });
});

test("この端末の部屋は「ここ」。つながっているタブレットがあれば「呼べる」、無ければ「つながらない」", () => {
  const base = { cameras: [], activityOf: none };
  expect(
    roomStatusOf({
      ...base,
      devices: [device("self")],
      presenceOf: () => "online",
      selfDeviceId: "self",
    }),
  ).toEqual({ kind: "self" });
  expect(
    roomStatusOf({
      ...base,
      devices: [device("a"), device("b")],
      presenceOf: (id) => (id === "b" ? "online" : "offline"),
    }),
  ).toEqual({ kind: "callable" });
  expect(roomStatusOf({ ...base, devices: [device("a")], presenceOf: () => "offline" })).toEqual({
    kind: "offline",
  });
  expect(roomStatusOf({ ...base, devices: [device("a")], presenceOf: () => "unknown" })).toEqual({
    kind: "unknown",
  });
});

test("タブレットの無い部屋は、カメラがあれば「カメラ」、照明・スイッチだけなら「照明」「スイッチ」、何も無ければ「端末なし」", () => {
  const base = { devices: [], presenceOf: () => "online" as const, activityOf: none };
  expect(roomStatusOf({ ...base, cameras: [camera("c")] })).toEqual({ kind: "camera" });
  expect(roomStatusOf({ ...base, cameras: [] })).toEqual({ kind: "empty" });
  const light = { kind: "light" as const };
  const fan = { kind: "switch" as const };
  expect(roomStatusOf({ ...base, cameras: [camera("c")], switches: [light] })).toEqual({
    kind: "camera",
  });
  expect(roomStatusOf({ ...base, cameras: [], switches: [fan, light] })).toEqual({
    kind: "switch",
    light: true,
  });
  expect(roomStatusOf({ ...base, cameras: [], switches: [fan] })).toEqual({
    kind: "switch",
    light: false,
  });
});
