import { beforeEach, expect, test } from "bun:test";
import {
  errorResponseSchema,
  type Principal,
  roomListResponseSchema,
  roomResponseSchema,
} from "@comu/shared";
import { adminUser, appAs, devicePrincipal, memberUser, resetDb } from "../../../test/helpers";
import { db } from "../../platform/db";
import { roomRoutes } from "./index";

const UNKNOWN_ID = "01900000-0000-7000-8000-0000000000ff";

beforeEach(resetDb);

function call(principal: Principal | null, method: string, path: string, body?: unknown) {
  return appAs(principal, roomRoutes).request(path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
}

async function errorCode(res: Response): Promise<string> {
  return errorResponseSchema.parse(await res.json()).error.code;
}

async function createRoom(name: string) {
  const res = await call(adminUser, "POST", "/", { name });
  expect(res.status).toBe(201);
  return roomResponseSchema.parse(await res.json()).room;
}

async function listNames(principal: Principal | null = adminUser): Promise<string[]> {
  const res = await call(principal, "GET", "/");
  expect(res.status).toBe(200);
  return roomListResponseSchema.parse(await res.json()).rooms.map((room) => room.name);
}

/** 管理者でなければ通れない入口。部屋 `id` に対する、変える操作の全部。 */
function mutations(id: string): [method: string, path: string, body?: unknown][] {
  return [
    ["POST", "/", { name: "書斎" }],
    ["PATCH", `/${id}`, { name: "書斎" }],
    ["DELETE", `/${id}`],
  ];
}

test("一覧は名前の順で、家族の利用者にも端末にも見える", async () => {
  await createRoom("kitchen");
  await createRoom("bedroom");
  await createRoom("living");

  const sorted = ["bedroom", "kitchen", "living"];
  expect(await listNames(adminUser)).toEqual(sorted);
  expect(await listNames(memberUser)).toEqual(sorted);
  expect(await listNames(devicePrincipal())).toEqual(sorted);
});

test("部屋が無ければ、一覧は空", async () => {
  expect(await listNames()).toEqual([]);
});

test("送り主が無ければ、一覧は 401", async () => {
  const res = await call(null, "GET", "/");
  expect(res.status).toBe(401);
  expect(await errorCode(res)).toBe("unauthenticated");
});

test("管理者は部屋を作れる", async () => {
  const before = Date.now();
  const room = await createRoom("リビング");

  expect(room.name).toBe("リビング");
  expect(new Date(room.createdAt).getTime()).toBeGreaterThanOrEqual(before - 1000);
  expect(await db.room.findUnique({ where: { id: room.id } })).toMatchObject({ name: "リビング" });
});

test("管理者は部屋の名前を変えられる", async () => {
  const room = await createRoom("リビング");

  const res = await call(adminUser, "PATCH", `/${room.id}`, { name: "居間" });
  expect(res.status).toBe(200);
  expect(roomResponseSchema.parse(await res.json()).room).toEqual({ ...room, name: "居間" });
  expect(await listNames()).toEqual(["居間"]);
});

test("管理者は部屋を消せる", async () => {
  const room = await createRoom("リビング");
  await createRoom("寝室");

  const res = await call(adminUser, "DELETE", `/${room.id}`);
  expect(res.status).toBe(204);
  expect(await res.text()).toBe("");
  expect(await listNames()).toEqual(["寝室"]);
});

test("管理者でない利用者と端末は、変える操作が 403。何も変わらない", async () => {
  const room = await createRoom("リビング");

  for (const principal of [memberUser, devicePrincipal()]) {
    for (const [method, path, body] of mutations(room.id)) {
      const res = await call(principal, method, path, body);
      expect([principal.kind, method, res.status]).toEqual([principal.kind, method, 403]);
      expect(await errorCode(res)).toBe("forbidden");
    }
  }
  expect(await listNames()).toEqual(["リビング"]);
});

test("送り主が無ければ、変える操作は 401。何も変わらない", async () => {
  const room = await createRoom("リビング");

  for (const [method, path, body] of mutations(room.id)) {
    const res = await call(null, method, path, body);
    expect([method, res.status]).toEqual([method, 401]);
    expect(await errorCode(res)).toBe("unauthenticated");
  }
  expect(await listNames()).toEqual(["リビング"]);
});

test("名前の前後の空白は落とす（作る時も、変える時も）", async () => {
  const room = await createRoom("  リビング\n");
  expect(room.name).toBe("リビング");

  const res = await call(adminUser, "PATCH", `/${room.id}`, { name: "\t居間 " });
  expect(res.status).toBe(200);
  expect(roomResponseSchema.parse(await res.json()).room.name).toBe("居間");
  expect(await listNames()).toEqual(["居間"]);
});

test("名前は 40 文字まで通る", async () => {
  const name = "あ".repeat(40);
  expect((await createRoom(name)).name).toBe(name);
});

test("名前が空・空白だけ・41 文字・無い・文字列でないなら 400。何も変わらない", async () => {
  const room = await createRoom("リビング");
  const badBodies = [{ name: "" }, { name: " \t\n" }, { name: "あ".repeat(41) }, {}, { name: 1 }];

  for (const body of badBodies) {
    for (const [method, path] of [
      ["POST", "/"],
      ["PATCH", `/${room.id}`],
    ] as const) {
      const res = await call(adminUser, method, path, body);
      expect([method, body, res.status]).toEqual([method, body, 400]);
      expect(await errorCode(res)).toBe("invalid_request");
    }
  }
  expect(await listNames()).toEqual(["リビング"]);
});

test("同じ名前の部屋は作れない（409 room_name_taken）", async () => {
  await createRoom("リビング");

  // 空白を落とした後の名前で比べる
  for (const name of ["リビング", " リビング "]) {
    const res = await call(adminUser, "POST", "/", { name });
    expect(res.status).toBe(409);
    expect(await errorCode(res)).toBe("room_name_taken");
  }
  expect(await listNames()).toEqual(["リビング"]);
});

test("ほかの部屋が使っている名前には変えられない（409 room_name_taken）", async () => {
  await createRoom("リビング");
  const bedroom = await createRoom("寝室");

  const res = await call(adminUser, "PATCH", `/${bedroom.id}`, { name: "リビング" });
  expect(res.status).toBe(409);
  expect(await errorCode(res)).toBe("room_name_taken");
  expect((await listNames()).sort()).toEqual(["リビング", "寝室"].sort());
});

test("今と同じ名前に変えるのは通る", async () => {
  const room = await createRoom("リビング");

  const res = await call(adminUser, "PATCH", `/${room.id}`, { name: "リビング" });
  expect(res.status).toBe(200);
  expect(roomResponseSchema.parse(await res.json()).room).toEqual(room);
});

test("無い部屋を変える・消すのは 404 room_not_found", async () => {
  await createRoom("リビング");

  // 名前が重なっていても、部屋が無いことを先に言う
  for (const [method, body] of [
    ["PATCH", { name: "寝室" }],
    ["PATCH", { name: "リビング" }],
    ["DELETE", undefined],
  ] as const) {
    const res = await call(adminUser, method, `/${UNKNOWN_ID}`, body);
    expect([method, res.status]).toEqual([method, 404]);
    expect(await errorCode(res)).toBe("room_not_found");
  }
  expect(await listNames()).toEqual(["リビング"]);
});

test("id が UUID でなければ 400 invalid_request", async () => {
  for (const [method, body] of [
    ["PATCH", { name: "寝室" }],
    ["DELETE", undefined],
  ] as const) {
    const res = await call(adminUser, method, "/not-a-uuid", body);
    expect([method, res.status]).toEqual([method, 400]);
    expect(await errorCode(res)).toBe("invalid_request");
  }
});

test("端末が残っている部屋は消せない（409 room_in_use）。部屋は残る", async () => {
  const room = await createRoom("リビング");
  const device = await db.device.create({
    data: { name: "リビングのタブレット", roomId: room.id, tokenHash: "a".repeat(64) },
  });

  const res = await call(adminUser, "DELETE", `/${room.id}`);
  expect(res.status).toBe(409);
  expect(await errorCode(res)).toBe("room_in_use");
  expect(await listNames()).toEqual(["リビング"]);

  // 端末が無くなれば消せる
  await db.device.delete({ where: { id: device.id } });
  expect((await call(adminUser, "DELETE", `/${room.id}`)).status).toBe(204);
  expect(await listNames()).toEqual([]);
});
