import { beforeEach, expect, test } from "bun:test";
import {
  errorResponseSchema,
  type Principal,
  SOUND_MAX_BYTES,
  SOUND_SLOTS,
  soundListResponseSchema,
  soundResponseSchema,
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
import { soundRoutes } from "./index";

beforeEach(resetDb);

const text = (value: string) => new TextEncoder().encode(value);
const WAV_HEAD = [...text("RIFF"), 0x24, 0, 0, 0, ...text("WAVE")];
const MP3_HEAD = [...text("ID3"), 4, 0];
const OGG_HEAD = [...text("OggS")];
const M4A_HEAD = [0, 0, 0, 0x20, ...text("ftypM4A ")];

/** 先頭だけが本物の、作り物の音（api は、先頭のバイトで形式を見分ける。音としては開かない）。 */
function fakeSound(head: number[], size = 64): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size).fill(7);
  bytes.set(head);
  return bytes;
}

function call(principal: Principal | null, method: string, path: string) {
  return appAs(principal, soundRoutes).request(path, { method });
}

function put(
  principal: Principal | null,
  slot: string,
  bytes: Uint8Array<ArrayBuffer>,
  headers: Record<string, string> = {},
) {
  return appAs(principal, soundRoutes).request(`/${slot}`, { method: "PUT", headers, body: bytes });
}

async function errorCode(res: Response): Promise<string> {
  return errorResponseSchema.parse(await res.json()).error.code;
}

async function list(principal: Principal | null = adminUser) {
  const res = await call(principal, "GET", "/");
  expect(res.status).toBe(200);
  return soundListResponseSchema.parse(await res.json()).sounds;
}

test("何も入れていなければ、一覧は空（どの所も、初めからの音）。取りに行くと 404", async () => {
  expect(await list()).toEqual([]);

  const res = await call(adminUser, "GET", "/ring/file");
  expect(res.status).toBe(404);
  expect(await errorCode(res)).toBe("sound_not_found");
});

test("管理者が音を入れると、一覧に出て、家族の利用者にも端末にも取れる", async () => {
  const wav = fakeSound(WAV_HEAD);

  const res = await put(adminUser, "ring", wav);
  expect(res.status).toBe(200);
  const { sound } = soundResponseSchema.parse(await res.json());
  expect(sound).toEqual({ slot: "ring", version: expect.any(String) });

  for (const principal of [adminUser, memberUser, devicePrincipal()]) {
    expect(await list(principal)).toEqual([sound]);
    const file = await call(principal, "GET", `/ring/file?v=${sound.version}`);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("audio/wav");
    expect(file.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(wav);
  }
});

test("どの所にも、別々の音を入れられる", async () => {
  for (const slot of SOUND_SLOTS) {
    expect((await put(adminUser, slot, fakeSound(WAV_HEAD))).status).toBe(200);
  }
  expect((await list()).map((sound) => sound.slot).sort()).toEqual([...SOUND_SLOTS].sort());
});

test("形式は、中身の先頭で見分ける（送り主の言う形式は見ない）", async () => {
  const cases: [number[], string][] = [
    [WAV_HEAD, "audio/wav"],
    [MP3_HEAD, "audio/mpeg"],
    [OGG_HEAD, "audio/ogg"],
    [M4A_HEAD, "audio/mp4"],
  ];
  for (const [head, type] of cases) {
    const res = await put(adminUser, "end", fakeSound(head), { "content-type": "text/html" });
    expect([type, res.status]).toEqual([type, 200]);
    expect((await call(adminUser, "GET", "/end/file")).headers.get("content-type")).toBe(type);
  }
});

test("音でない物（HTML・画像・空）は 415 unsupported_sound。前の音は残る", async () => {
  const wav = fakeSound(WAV_HEAD);
  await put(adminUser, "ring", wav);

  const notSounds = [
    text("<!doctype html><script>alert(1)</script>"),
    fakeSound([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    new Uint8Array(0),
  ];
  for (const body of notSounds) {
    const res = await put(adminUser, "ring", body, { "content-type": "audio/wav" });
    expect(res.status).toBe(415);
    expect(await errorCode(res)).toBe("unsupported_sound");
  }
  const kept = await call(adminUser, "GET", "/ring/file");
  expect(new Uint8Array(await kept.arrayBuffer())).toEqual(wav);
});

test("上限ちょうどは通り、1 バイトでも越えると 413 file_too_large", async () => {
  expect((await put(adminUser, "ring", fakeSound(WAV_HEAD, SOUND_MAX_BYTES))).status).toBe(200);

  const res = await put(adminUser, "ring", fakeSound(WAV_HEAD, SOUND_MAX_BYTES + 1));
  expect(res.status).toBe(413);
  expect(await errorCode(res)).toBe("file_too_large");
  const kept = await db.sound.findUniqueOrThrow({ where: { slot: "ring" } });
  expect(kept.bytes.length).toBe(SOUND_MAX_BYTES);
});

test("入れ替えると、版が変わる。版の合った取り方だけ、長く覚えさせる", async () => {
  const first = soundResponseSchema.parse(
    await (await put(adminUser, "ring", fakeSound(WAV_HEAD))).json(),
  ).sound;
  await Bun.sleep(5);
  const mp3 = fakeSound(MP3_HEAD);
  const second = soundResponseSchema.parse(await (await put(adminUser, "ring", mp3)).json()).sound;
  expect(second.version).not.toBe(first.version);
  expect(await list()).toEqual([second]);

  const current = await call(adminUser, "GET", `/ring/file?v=${second.version}`);
  expect(current.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
  expect(new Uint8Array(await current.arrayBuffer())).toEqual(mp3);

  for (const query of [`?v=${first.version}`, ""]) {
    const res = await call(adminUser, "GET", `/ring/file${query}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-cache");
  }
});

test("管理者は、初めからの音に戻せる。もう無くても、失敗にしない。ほかの所の音は残る", async () => {
  await put(adminUser, "ring", fakeSound(WAV_HEAD));
  await put(adminUser, "end", fakeSound(WAV_HEAD));

  for (let time = 0; time < 2; time++) {
    expect((await call(adminUser, "DELETE", "/ring")).status).toBe(204);
  }
  expect((await list()).map((sound) => sound.slot)).toEqual(["end"]);
  expect((await call(adminUser, "GET", "/ring/file")).status).toBe(404);
});

test("変えられるのは管理者だけ（家族と端末は 403、送り主なしは 401）。何も変わらない", async () => {
  await put(adminUser, "end", fakeSound(WAV_HEAD));

  for (const principal of [memberUser, devicePrincipal()]) {
    expect((await put(principal, "ring", fakeSound(WAV_HEAD))).status).toBe(403);
    expect((await call(principal, "DELETE", "/end")).status).toBe(403);
  }
  expect((await put(null, "ring", fakeSound(WAV_HEAD))).status).toBe(401);
  expect((await call(null, "DELETE", "/end")).status).toBe(401);
  expect((await call(null, "GET", "/")).status).toBe(401);
  expect((await call(null, "GET", "/end/file")).status).toBe(401);
  expect((await list()).map((sound) => sound.slot)).toEqual(["end"]);
});

test("無い所の名前は 400 invalid_request", async () => {
  for (const res of [
    await put(adminUser, "doorbell", fakeSound(WAV_HEAD)),
    await call(adminUser, "GET", "/doorbell/file"),
    await call(adminUser, "DELETE", "/doorbell"),
  ]) {
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("invalid_request");
  }
  expect(await db.sound.count()).toBe(0);
});

test("入れる・戻すたびに sounds.changed を知らせる。変わらなかった時は知らせない", async () => {
  const changed = [{ name: "sounds.changed", payload: {} }];

  expect(await eventsDuring(() => put(adminUser, "ring", fakeSound(WAV_HEAD)))).toEqual(changed);
  expect(await eventsDuring(() => call(adminUser, "DELETE", "/ring"))).toEqual(changed);

  expect(await eventsDuring(() => call(adminUser, "DELETE", "/ring"))).toEqual([]);
  expect(await eventsDuring(() => put(adminUser, "ring", text("<html>")))).toEqual([]);
  expect(await eventsDuring(() => put(memberUser, "ring", fakeSound(WAV_HEAD)))).toEqual([]);
});
