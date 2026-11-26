import { beforeEach, expect, test } from "bun:test";
import {
  errorResponseSchema,
  type Principal,
  ROOM_IMAGE_MAX_BYTES,
  roomListResponseSchema,
  roomResponseSchema,
} from "@comu/shared";
import {
  adminUser,
  appAs,
  devicePrincipal,
  eventsDuring,
  memberUser,
  resetDb,
} from "../../../test/helpers";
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
    ["DELETE", `/${id}/image`],
  ];
}

// --- 部屋の画像 ---

const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_HEAD = [0xff, 0xd8, 0xff, 0xe0];
const WEBP_HEAD = [0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];

/** 先頭だけが本物の、作り物の画像（api は、先頭のバイトで形式を見分ける。絵としては開かない）。 */
function fakeImage(head: number[], size = 64): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size).fill(7);
  bytes.set(head);
  return bytes;
}

function putImage(
  principal: Principal | null,
  id: string,
  bytes: Uint8Array<ArrayBuffer>,
  headers: Record<string, string> = {},
) {
  return appAs(principal, roomRoutes).request(`/${id}/image`, {
    method: "PUT",
    headers,
    body: bytes,
  });
}

async function listRoomsAs(principal: Principal | null = adminUser) {
  const res = await call(principal, "GET", "/");
  return roomListResponseSchema.parse(await res.json()).rooms;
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

test("作る・名前を変える・消すたびに rooms.changed を知らせる。変わらなかった時は知らせない", async () => {
  const changed = { name: "rooms.changed", payload: {} };
  let roomId = "";

  expect(
    await eventsDuring(async () => {
      roomId = (await createRoom("リビング")).id;
    }),
  ).toEqual([changed]);
  expect(
    await eventsDuring(() => call(adminUser, "PATCH", `/${roomId}`, { name: "居間" })),
  ).toEqual([changed]);
  expect(await eventsDuring(() => call(adminUser, "DELETE", `/${roomId}`))).toEqual([changed]);

  expect(
    await eventsDuring(async () => {
      await call(adminUser, "GET", "/");
      await call(memberUser, "POST", "/", { name: "書斎" });
      await call(adminUser, "POST", "/", { name: "" });
      await call(adminUser, "PATCH", `/${UNKNOWN_ID}`, { name: "書斎" });
      await call(adminUser, "DELETE", `/${UNKNOWN_ID}`);
    }),
  ).toEqual([]);
});

// --- 部屋の画像 ---

test("新しい部屋に、画像は無い（imageVersion は null、取りに行くと 404）", async () => {
  const room = await createRoom("リビング");
  expect(room.imageVersion).toBeNull();

  const res = await call(adminUser, "GET", `/${room.id}/image`);
  expect(res.status).toBe(404);
  expect(await errorCode(res)).toBe("room_image_not_found");
});

test("管理者が画像を入れると、一覧に版が出て、家族の利用者にも端末にも取れる", async () => {
  const room = await createRoom("リビング");
  const png = fakeImage(PNG_HEAD);

  const put = await putImage(adminUser, room.id, png);
  expect(put.status).toBe(200);
  const saved = roomResponseSchema.parse(await put.json()).room;
  expect(saved).toEqual({ ...room, imageVersion: expect.any(String) });
  expect(await listRoomsAs()).toEqual([saved]);

  for (const principal of [adminUser, memberUser, devicePrincipal()]) {
    const res = await call(principal, "GET", `/${room.id}/image?v=${saved.imageVersion}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(png);
  }
});

test("形式は、中身の先頭で見分ける（送り主の言う形式は見ない）", async () => {
  const room = await createRoom("リビング");
  const cases: [number[], string][] = [
    [PNG_HEAD, "image/png"],
    [JPEG_HEAD, "image/jpeg"],
    [WEBP_HEAD, "image/webp"],
  ];
  for (const [head, type] of cases) {
    const put = await putImage(adminUser, room.id, fakeImage(head), {
      "content-type": "text/html",
    });
    expect([type, put.status]).toEqual([type, 200]);
    const res = await call(adminUser, "GET", `/${room.id}/image`);
    expect(res.headers.get("content-type")).toBe(type);
  }
});

test("画像でない物（SVG・HTML・空）は 415 unsupported_image。前の画像は残る", async () => {
  const room = await createRoom("リビング");
  const png = fakeImage(PNG_HEAD);
  await putImage(adminUser, room.id, png);

  const text = (value: string) => new TextEncoder().encode(value);
  const notImages = [
    text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    text("<!doctype html><script>alert(1)</script>"),
    // RIFF だが WebP ではない（WAV）
    fakeImage([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]),
    new Uint8Array(0),
  ];
  for (const body of notImages) {
    const res = await putImage(adminUser, room.id, body, { "content-type": "image/png" });
    expect(res.status).toBe(415);
    expect(await errorCode(res)).toBe("unsupported_image");
  }
  const res = await call(adminUser, "GET", `/${room.id}/image`);
  expect(new Uint8Array(await res.arrayBuffer())).toEqual(png);
});

test("上限ちょうどは通り、1 バイトでも越えると 413 file_too_large（長さを言っても、言わなくても）", async () => {
  const room = await createRoom("リビング");

  const atLimit = await putImage(adminUser, room.id, fakeImage(PNG_HEAD, ROOM_IMAGE_MAX_BYTES));
  expect(atLimit.status).toBe(200);

  const tooBig = fakeImage(PNG_HEAD, ROOM_IMAGE_MAX_BYTES + 1);
  const withAndWithoutLength: Record<string, string>[] = [
    {},
    { "content-length": String(tooBig.length) },
  ];
  for (const headers of withAndWithoutLength) {
    const res = await putImage(adminUser, room.id, tooBig, headers);
    expect(res.status).toBe(413);
    expect(await errorCode(res)).toBe("file_too_large");
  }
  const kept = await db.roomImage.findUniqueOrThrow({ where: { roomId: room.id } });
  expect(kept.bytes.length).toBe(ROOM_IMAGE_MAX_BYTES);
});

test("画像を入れ替えると、版が変わる。版の合った取り方だけ、長く覚えさせる", async () => {
  const room = await createRoom("リビング");
  const first = roomResponseSchema.parse(
    await (await putImage(adminUser, room.id, fakeImage(PNG_HEAD))).json(),
  ).room;
  await Bun.sleep(5);
  const jpeg = fakeImage(JPEG_HEAD);
  const second = roomResponseSchema.parse(
    await (await putImage(adminUser, room.id, jpeg)).json(),
  ).room;
  expect(second.imageVersion).not.toBe(first.imageVersion);

  const current = await call(adminUser, "GET", `/${room.id}/image?v=${second.imageVersion}`);
  expect(current.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
  expect(new Uint8Array(await current.arrayBuffer())).toEqual(jpeg);

  // 古い版や、版なしで取った物は、次も確かめ直させる（古い画像を、覚えさせない）
  for (const query of [`?v=${first.imageVersion}`, ""]) {
    const res = await call(adminUser, "GET", `/${room.id}/image${query}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-cache");
  }
});

test("管理者は画像を外せる。もう無くても、失敗にしない", async () => {
  const room = await createRoom("リビング");
  await putImage(adminUser, room.id, fakeImage(PNG_HEAD));

  for (let time = 0; time < 2; time++) {
    const res = await call(adminUser, "DELETE", `/${room.id}/image`);
    expect(res.status).toBe(204);
  }
  expect(await listRoomsAs()).toEqual([room]);
  expect((await call(adminUser, "GET", `/${room.id}/image`)).status).toBe(404);
});

test("画像を入れられるのは管理者だけ（家族と端末は 403、送り主なしは 401）。本文は読まない", async () => {
  const room = await createRoom("リビング");

  for (const principal of [memberUser, devicePrincipal()]) {
    const res = await putImage(principal, room.id, fakeImage(PNG_HEAD));
    expect(res.status).toBe(403);
  }
  expect((await putImage(null, room.id, fakeImage(PNG_HEAD))).status).toBe(401);
  expect((await call(null, "GET", `/${room.id}/image`)).status).toBe(401);
  expect(await db.roomImage.count()).toBe(0);
});

test("無い部屋の画像を入れる・外すのは 404 room_not_found", async () => {
  const put = await putImage(adminUser, UNKNOWN_ID, fakeImage(PNG_HEAD));
  expect(put.status).toBe(404);
  expect(await errorCode(put)).toBe("room_not_found");

  const del = await call(adminUser, "DELETE", `/${UNKNOWN_ID}/image`);
  expect(del.status).toBe(404);
  expect(await errorCode(del)).toBe("room_not_found");
});

test("部屋を消すと、画像も消える", async () => {
  const room = await createRoom("リビング");
  await putImage(adminUser, room.id, fakeImage(PNG_HEAD));

  expect((await call(adminUser, "DELETE", `/${room.id}`)).status).toBe(204);
  expect(await db.roomImage.count()).toBe(0);
});

test("画像を入れる・外すたびに rooms.changed を知らせる。変わらなかった時は知らせない", async () => {
  const room = await createRoom("リビング");
  const changed = [{ name: "rooms.changed", payload: {} }];

  expect(await eventsDuring(() => putImage(adminUser, room.id, fakeImage(PNG_HEAD)))).toEqual(
    changed,
  );
  expect(await eventsDuring(() => call(adminUser, "DELETE", `/${room.id}/image`))).toEqual(changed);

  expect(await eventsDuring(() => call(adminUser, "DELETE", `/${room.id}/image`))).toEqual([]);
  expect(
    await eventsDuring(() => putImage(adminUser, room.id, new TextEncoder().encode("<svg/>"))),
  ).toEqual([]);
  expect(await eventsDuring(() => putImage(memberUser, room.id, fakeImage(PNG_HEAD)))).toEqual([]);
});
