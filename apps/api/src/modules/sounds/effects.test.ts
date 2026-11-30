import { beforeEach, expect, test } from "bun:test";
import {
  errorResponseSchema,
  type Principal,
  playSoundEffectResponseSchema,
  type RealtimeServerMessage,
  SOUND_EFFECT_MAX_COUNT,
  SOUND_MAX_BYTES,
  type SoundEffect,
  soundEffectListResponseSchema,
  soundEffectResponseSchema,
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
import { createSoundEffects, type SoundPorts } from "./index";

beforeEach(resetDb);

const LIVING = "01900000-0000-7000-8000-0000000000a1";
const KITCHEN = "01900000-0000-7000-8000-0000000000a2";
const WALL = "01900000-0000-7000-8000-0000000000d1";
const SHELF = "01900000-0000-7000-8000-0000000000d2";
const FRIDGE = "01900000-0000-7000-8000-0000000000d3";

/** 手で書いた、ほかのモジュールの代わり。リビングに 2 台、台所に 1 台。送った合図を覚える。 */
function fakePorts(online: string[] = [WALL, SHELF, FRIDGE]) {
  const sent: { deviceIds: string[]; userIds: string[]; message: RealtimeServerMessage }[] = [];
  const rooms: Record<string, string[]> = { [LIVING]: [WALL, SHELF], [KITCHEN]: [FRIDGE] };
  const ports: SoundPorts = {
    roomDeviceIds: async (roomId) => rooms[roomId] ?? null,
    deviceExists: async (deviceId) => Object.values(rooms).flat().includes(deviceId),
    onlineDeviceIds: async () => online,
    notify: async (audience, message) => void sent.push({ ...audience, message }),
  };
  return { ports, sent };
}

const text = (value: string) => new TextEncoder().encode(value);
const WAV_HEAD = [...text("RIFF"), 0x24, 0, 0, 0, ...text("WAVE")];

/** 先頭だけが本物の、作り物の音。 */
function fakeSound(size = 64): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size).fill(7);
  bytes.set(WAV_HEAD);
  return bytes;
}

function routesAs(principal: Principal | null, ports = fakePorts().ports) {
  return appAs(principal, createSoundEffects(ports));
}

async function errorCode(res: Response): Promise<string> {
  return errorResponseSchema.parse(await res.json()).error.code;
}

async function list(principal: Principal = adminUser) {
  const res = await routesAs(principal).request("/");
  expect(res.status).toBe(200);
  return soundEffectListResponseSchema.parse(await res.json()).effects;
}

function add(principal: Principal | null, name: string, body: Uint8Array<ArrayBuffer>) {
  return routesAs(principal).request(`/?name=${encodeURIComponent(name)}`, {
    method: "POST",
    body,
  });
}

/** 鳴らす。宛先は、部屋の id（文字）か、タブレット 1 台（`{ deviceId }`）。 */
function play(
  principal: Principal | null,
  id: string,
  target: string | { deviceId: string },
  ports: SoundPorts,
) {
  return routesAs(principal, ports).request(`/${id}/play`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(typeof target === "string" ? { roomId: target } : target),
  });
}

const BUILT_IN: SoundEffect[] = [
  { kind: "built-in", id: "pinpon", name: "ピンポン" },
  { kind: "built-in", id: "chime", name: "チャイム" },
  { kind: "built-in", id: "fanfare", name: "ファンファーレ" },
  { kind: "built-in", id: "boo", name: "ブッブー" },
];

test("一覧: 初めは、初めから入っている効果音だけ。誰でも（人も端末も）読める。ログインしていなければ 401", async () => {
  for (const principal of [adminUser, memberUser, devicePrincipal()]) {
    expect(await list(principal)).toEqual(BUILT_IN);
  }
  expect((await routesAs(null).request("/")).status).toBe(401);
});

test("管理者が入れると、初めからの物の後に、入れた順に並ぶ。中身も取れる。知らせる", async () => {
  const sound = fakeSound();
  let effect: unknown;
  const seen = await eventsDuring(async () => {
    const res = await add(adminUser, "  ごはんだよ  ", sound);
    expect(res.status).toBe(201);
    effect = soundEffectResponseSchema.parse(await res.json()).effect;
  });
  expect(seen.map((event) => event.name)).toEqual(["sounds.changed"]);
  expect(effect).toEqual({
    kind: "file",
    id: expect.any(String),
    name: "ごはんだよ",
    version: expect.any(String),
  });
  await Bun.sleep(5);
  await add(adminUser, "おふろ", fakeSound());
  const effects = await list(memberUser);
  expect(effects.map((e) => e.name)).toEqual([
    ...BUILT_IN.map((e) => e.name),
    "ごはんだよ",
    "おふろ",
  ]);

  const first = effects[4];
  if (first?.kind !== "file") throw new Error("入れた効果音が無い");
  const file = await routesAs(devicePrincipal()).request(`/${first.id}/file?v=${first.version}`);
  expect(file.status).toBe(200);
  expect(file.headers.get("content-type")).toBe("audio/wav");
  expect(file.headers.get("cache-control")).toContain("immutable");
  expect(new Uint8Array(await file.arrayBuffer())).toEqual(sound);
});

test("入れられるのは管理者だけ。名前・形式・大きさ・数を確かめる", async () => {
  expect((await add(memberUser, "ごはん", fakeSound())).status).toBe(403);
  expect((await add(devicePrincipal(), "ごはん", fakeSound())).status).toBe(403);
  for (const name of ["", "   ", "あ".repeat(21)]) {
    expect((await add(adminUser, name, fakeSound())).status).toBe(400);
  }
  const html = await add(adminUser, "ごはん", text("<!doctype html>") as Uint8Array<ArrayBuffer>);
  expect(html.status).toBe(415);
  expect(await errorCode(html)).toBe("unsupported_sound");
  const big = await add(adminUser, "ごはん", fakeSound(SOUND_MAX_BYTES + 1));
  expect(big.status).toBe(413);

  await db.soundEffect.createMany({
    data: Array.from({ length: SOUND_EFFECT_MAX_COUNT }, (_, index) => ({
      name: `音 ${index}`,
      contentType: "audio/wav",
      bytes: fakeSound(),
    })),
  });
  const full = await add(adminUser, "ごはん", fakeSound());
  expect(full.status).toBe(409);
  expect(await errorCode(full)).toBe("too_many_sound_effects");
});

test("外せるのは管理者だけ。外すと一覧から消え、知らせる。初めからの物は外せない", async () => {
  const res = await add(adminUser, "ごはん", fakeSound());
  const { effect } = soundEffectResponseSchema.parse(await res.json());
  expect((await routesAs(memberUser).request(`/${effect.id}`, { method: "DELETE" })).status).toBe(
    403,
  );
  const seen = await eventsDuring(async () => {
    const gone = await routesAs(adminUser).request(`/${effect.id}`, { method: "DELETE" });
    expect(gone.status).toBe(204);
  });
  expect(seen.map((event) => event.name)).toEqual(["sounds.changed"]);
  expect(await list()).toEqual(BUILT_IN);
  // もう無くても、失敗にしない
  expect((await routesAs(adminUser).request(`/${effect.id}`, { method: "DELETE" })).status).toBe(
    204,
  );
  expect((await routesAs(adminUser).request("/pinpon", { method: "DELETE" })).status).toBe(400);
  const missing = await routesAs(adminUser).request(`/${effect.id}/file`);
  expect(missing.status).toBe(404);
  expect(await errorCode(missing)).toBe("sound_effect_not_found");
});

test("鳴らす: その部屋の、つながっているタブレットにだけ、効果音と送り主を送る", async () => {
  const { ports, sent } = fakePorts([WALL, FRIDGE]);
  const res = await play(memberUser, "pinpon", LIVING, ports);
  expect(res.status).toBe(200);
  expect(playSoundEffectResponseSchema.parse(await res.json())).toEqual({ played: 1 });
  expect(sent).toEqual([
    {
      deviceIds: [WALL],
      userIds: [],
      message: {
        type: "soundEffect",
        effect: { kind: "built-in", id: "pinpon", name: "ピンポン" },
        from: { kind: "user", name: "家族" },
      },
    },
  ]);
});

test("鳴らす: 入れた効果音も鳴らせる。タブレットから鳴らすと、自分では鳴らさない", async () => {
  const { effect } = soundEffectResponseSchema.parse(
    await (await add(adminUser, "ごはん", fakeSound())).json(),
  );
  const { ports, sent } = fakePorts();
  const wall = devicePrincipal({ deviceId: WALL, roomId: LIVING });
  const res = await play(wall, effect.id, LIVING, ports);
  expect(playSoundEffectResponseSchema.parse(await res.json())).toEqual({ played: 1 });
  expect(sent[0]?.deviceIds).toEqual([SHELF]);
  expect(sent[0]?.message).toEqual({
    type: "soundEffect",
    effect,
    from: { kind: "device", name: "リビングのタブレット" },
  });
});

test("鳴らす: タブレット 1 台を選ぶと、同じ部屋のほかのタブレットでは鳴らさない", async () => {
  const { ports, sent } = fakePorts();
  const res = await play(memberUser, "chime", { deviceId: SHELF }, ports);
  expect(playSoundEffectResponseSchema.parse(await res.json())).toEqual({ played: 1 });
  expect(sent.map((s) => s.deviceIds)).toEqual([[SHELF]]);

  // 選んだ 1 台が、つながっていない・鳴らした端末自身・無い時は、断る
  const offline = await play(memberUser, "chime", { deviceId: SHELF }, fakePorts([WALL]).ports);
  expect(await errorCode(offline)).toBe("nobody_reachable");
  const wall = devicePrincipal({ deviceId: WALL, roomId: LIVING });
  const self = await play(wall, "chime", { deviceId: WALL }, ports);
  expect(self.status).toBe(409);
  const away = await play(
    memberUser,
    "chime",
    { deviceId: "01900000-0000-7000-8000-0000000000dd" },
    ports,
  );
  expect(away.status).toBe(404);
  expect(await errorCode(away)).toBe("device_not_found");
  expect(sent).toHaveLength(1);
});

test("鳴らす: 鳴らせるタブレットが無い・部屋が無い・効果音が無い時は、断って、何も送らない", async () => {
  const { ports, sent } = fakePorts([]);
  const nobody = await play(adminUser, "chime", KITCHEN, ports);
  expect(nobody.status).toBe(409);
  expect(await errorCode(nobody)).toBe("nobody_reachable");

  const awayRoom = await play(adminUser, "chime", "01900000-0000-7000-8000-0000000000ff", ports);
  expect(awayRoom.status).toBe(404);
  expect(await errorCode(awayRoom)).toBe("room_not_found");

  const awayEffect = await play(adminUser, "01900000-0000-7000-8000-0000000000ee", LIVING, ports);
  expect(awayEffect.status).toBe(404);
  expect(await errorCode(awayEffect)).toBe("sound_effect_not_found");

  expect((await play(adminUser, "nhk-chime", LIVING, ports)).status).toBe(400);
  expect((await play(null, "chime", LIVING, ports)).status).toBe(401);
  expect(sent).toEqual([]);
});
