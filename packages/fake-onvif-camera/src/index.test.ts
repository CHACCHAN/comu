// 作り物の ONVIF のカメラが、ONVIF のカメラのように答えるか（認証・XAddr・パン/チルト・映像）。
// 本物の相手（Home Assistant の ONVIF の連携）でも確かめてある（.devcontainer/homeassistant/setup.ts）。
import { afterEach, expect, test } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import { type FakeOnvifCamera, type FakeOnvifCameraOptions, startFakeOnvifCamera } from "./index";
import { child, parseXml, path, type XmlElement } from "./xml";

const USER = "admin";
const PASSWORD = "camera-test-password";
const NS = {
  tds: "http://www.onvif.org/ver10/device/wsdl",
  trt: "http://www.onvif.org/ver10/media/wsdl",
  tptz: "http://www.onvif.org/ver20/ptz/wsdl",
  tt: "http://www.onvif.org/ver10/schema",
};
const PATHS = {
  tds: "/onvif/device_service",
  trt: "/onvif/media_service",
  tptz: "/onvif/ptz_service",
};

const started: FakeOnvifCamera[] = [];
afterEach(async () => {
  for (const camera of started.splice(0)) await camera.stop();
});

/** 時計を手で進められるカメラ（パン・チルトの動きの試験に）。 */
async function start(options: Partial<FakeOnvifCameraOptions> = {}) {
  const clock = { now: 0 };
  const camera = await startFakeOnvifCamera({
    username: USER,
    password: PASSWORD,
    width: 320,
    height: 180,
    now: () => clock.now,
    ...options,
  });
  started.push(camera);
  return { camera, clock };
}

type Credentials = { username: string; password: string };

/** WS-Security の UsernameToken（PasswordDigest）。Home Assistant の onvif-zeep-async と同じ作り方。 */
function security({ username, password }: Credentials): string {
  const nonce = randomBytes(16);
  const created = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const digest = createHash("sha1")
    .update(Buffer.concat([nonce, Buffer.from(created + password, "utf8")]))
    .digest("base64");
  return `<soap-env:Header><wsse:Security xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd"><wsse:UsernameToken><wsse:Username>${username}</wsse:Username><wsse:Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">${digest}</wsse:Password><wsse:Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">${nonce.toString("base64")}</wsse:Nonce><wsu:Created xmlns:wsu="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">${created}</wsu:Created></wsse:UsernameToken></wsse:Security></soap-env:Header>`;
}

async function call(
  camera: FakeOnvifCamera,
  service: keyof typeof PATHS,
  operation: string,
  inner = "",
  options: { credentials?: Credentials | null; host?: string } = {},
): Promise<{ status: number; body: XmlElement }> {
  const credentials =
    options.credentials === undefined
      ? { username: USER, password: PASSWORD }
      : options.credentials;
  const envelope = `<?xml version="1.0" encoding="utf-8"?><soap-env:Envelope xmlns:soap-env="http://www.w3.org/2003/05/soap-envelope">${credentials ? security(credentials) : ""}<soap-env:Body><ns0:${operation} xmlns:ns0="${NS[service]}" xmlns:tt="${NS.tt}">${inner}</ns0:${operation}></soap-env:Body></soap-env:Envelope>`;
  const res = await fetch(`${camera.url}${PATHS[service]}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/soap+xml; charset=utf-8",
      ...(options.host ? { Host: options.host } : {}),
    },
    body: envelope,
  });
  const body = child(parseXml(await res.text()), "Body");
  if (body === undefined) throw new Error("Body が無い");
  return { status: res.status, body };
}

/** SOAP の誤りの、いちばん奥の下位の code（ter:NotAuthorized など）。 */
function faultSubcodes(body: XmlElement): string[] {
  const codes: string[] = [];
  let subcode = path(body, "Fault", "Code", "Subcode");
  while (subcode) {
    codes.push(child(subcode, "Value")?.text.trim() ?? "");
    subcode = child(subcode, "Subcode");
  }
  return codes;
}

const ptzInner = (inner: string) => `<ns0:ProfileToken>profile_1</ns0:ProfileToken>${inner}`;

test("時刻は、認証が無くても答える（ONVIF の決まり）", async () => {
  const { camera } = await start();
  const { status, body } = await call(camera, "tds", "GetSystemDateAndTime", "", {
    credentials: null,
  });
  expect(status).toBe(200);
  const utc = path(
    body,
    "GetSystemDateAndTimeResponse",
    "SystemDateAndTime",
    "UTCDateTime",
    "Date",
  );
  expect(Number(child(utc, "Year")?.text)).toBe(new Date().getUTCFullYear());
});

test("正しいアカウントなら答え、パスワード・利用者が違うか、認証が無ければ NotAuthorized で断る", async () => {
  const { camera } = await start();
  const ok = await call(camera, "tds", "GetDeviceInformation");
  expect(ok.status).toBe(200);
  expect(path(ok.body, "GetDeviceInformationResponse", "Model")?.text).toBe("Fake PTZ");

  for (const credentials of [
    { username: USER, password: "wrong" },
    { username: "someone", password: PASSWORD },
    null,
  ]) {
    const denied = await call(camera, "tds", "GetDeviceInformation", "", { credentials });
    expect(denied.status).toBe(400);
    expect(path(denied.body, "Fault", "Code", "Value")?.text).toBe("env:Sender");
    expect(faultSubcodes(denied.body)).toEqual(["ter:NotAuthorized"]);
  }
});

test("XAddr は、頼みの Host から作る。イベントと画質は出さない", async () => {
  const { camera } = await start();
  const { body } = await call(
    camera,
    "tds",
    "GetServices",
    "<ns0:IncludeCapability>false</ns0:IncludeCapability>",
    {
      host: "camera:8080",
    },
  );
  const services = (child(body, "GetServicesResponse")?.children ?? []).map((service) => [
    child(service, "Namespace")?.text,
    child(service, "XAddr")?.text,
  ]);
  expect(services).toEqual([
    [NS.tds, "http://camera:8080/onvif/device_service"],
    [NS.trt, "http://camera:8080/onvif/media_service"],
    [NS.tptz, "http://camera:8080/onvif/ptz_service"],
  ]);

  const caps = await call(camera, "tds", "GetCapabilities", "<ns0:Category>All</ns0:Category>");
  const kinds = (path(caps.body, "GetCapabilitiesResponse", "Capabilities")?.children ?? []).map(
    (c) => c.local,
  );
  expect(kinds).toEqual(["Device", "Media", "PTZ"]);
});

test("配信の設定は H.264 の 1 つで、パン・チルトの空間を持つ。映像の URL は streamUri", async () => {
  const { camera } = await start({ streamUri: "rtsp://go2rtc:8554/test" });
  const { body } = await call(camera, "trt", "GetProfiles");
  const profiles = child(body, "GetProfilesResponse")?.children ?? [];
  expect(profiles).toHaveLength(1);
  const profile = profiles[0];
  expect(profile?.attrs.token).toBe("profile_1");
  expect(path(profile, "VideoEncoderConfiguration", "Encoding")?.text).toBe("H264");
  expect(path(profile, "VideoEncoderConfiguration", "Resolution", "Width")?.text).toBe("320");
  const ptz = child(profile, "PTZConfiguration");
  for (const space of [
    "DefaultAbsolutePantTiltPositionSpace",
    "DefaultRelativePanTiltTranslationSpace",
    "DefaultContinuousPanTiltVelocitySpace",
  ]) {
    expect(child(ptz, space)?.text).toContain("Generic");
  }

  const uri = await call(
    camera,
    "trt",
    "GetStreamUri",
    `<ns0:StreamSetup><tt:Stream>RTP-Unicast</tt:Stream><tt:Transport><tt:Protocol>RTSP</tt:Protocol></tt:Transport></ns0:StreamSetup>${ptzInner("")}`,
  );
  expect(path(uri.body, "GetStreamUriResponse", "MediaUri", "Uri")?.text).toBe(
    "rtsp://go2rtc:8554/test",
  );
  // 静止画は無い
  const caps = await call(camera, "trt", "GetServiceCapabilities");
  expect(path(caps.body, "GetServiceCapabilitiesResponse", "Capabilities")?.attrs.SnapshotUri).toBe(
    "false",
  );
});

test("RelativeMove は、決まった速さで進み、-1〜1 に収まる", async () => {
  const { camera, clock } = await start({ maxSpeed: 0.5 });
  await call(
    camera,
    "tptz",
    "RelativeMove",
    ptzInner(`<ns0:Translation><tt:PanTilt x="-0.1" y="0.2"/></ns0:Translation>`),
  );
  // まだ動いていない（時が進んでいない）
  expect(camera.position()).toEqual({ pan: 0, tilt: 0 });
  expect(camera.moving()).toBe(true);
  clock.now = 200;
  // 0.5 / 秒で 0.2 秒 → 0.1。パンは着いた、チルトは途中
  expect(camera.position().pan).toBeCloseTo(-0.1);
  expect(camera.position().tilt).toBeCloseTo(0.1);
  clock.now = 1000;
  expect(camera.position().pan).toBeCloseTo(-0.1);
  expect(camera.position().tilt).toBeCloseTo(0.2);
  expect(camera.moving()).toBe(false);

  // 速さの割合（Speed）は、いちばん速い時に掛ける
  await call(
    camera,
    "tptz",
    "RelativeMove",
    ptzInner(
      `<ns0:Translation><tt:PanTilt x="0.1" y="0"/></ns0:Translation><ns0:Speed><tt:PanTilt x="0.5" y="0.5"/></ns0:Speed>`,
    ),
  );
  clock.now = 1400;
  expect(camera.position().pan).toBeCloseTo(0);

  // 端を越える頼みは、端で止まる
  await call(
    camera,
    "tptz",
    "RelativeMove",
    ptzInner(`<ns0:Translation><tt:PanTilt x="5" y="-5"/></ns0:Translation>`),
  );
  clock.now = 20_000;
  expect(camera.position()).toEqual({ pan: 1, tilt: -1 });
});

test("AbsoluteMove は、その向きへ。範囲の外は端にする。GetStatus が今の向きを返す", async () => {
  const { camera, clock } = await start({ maxSpeed: 0.5 });
  await call(
    camera,
    "tptz",
    "AbsoluteMove",
    ptzInner(`<ns0:Position><tt:PanTilt x="0.3" y="-0.2"/></ns0:Position>`),
  );
  clock.now = 5000;
  expect(camera.position().pan).toBeCloseTo(0.3);
  expect(camera.position().tilt).toBeCloseTo(-0.2);

  await call(
    camera,
    "tptz",
    "AbsoluteMove",
    ptzInner(`<ns0:Position><tt:PanTilt x="-3" y="3"/></ns0:Position>`),
  );
  clock.now = 20_000;
  expect(camera.position()).toEqual({ pan: -1, tilt: 1 });

  const { body } = await call(camera, "tptz", "GetStatus", ptzInner(""));
  const status = path(body, "GetStatusResponse", "PTZStatus");
  expect(path(status, "Position", "PanTilt")?.attrs).toMatchObject({ x: "-1", y: "1" });
  expect(path(status, "MoveStatus", "PanTilt")?.text).toBe("IDLE");
});

test("ContinuousMove は、Stop か Timeout まで回り続ける", async () => {
  const { camera, clock } = await start({ maxSpeed: 0.5 });
  await call(
    camera,
    "tptz",
    "ContinuousMove",
    ptzInner(`<ns0:Velocity><tt:PanTilt x="0.5" y="0"/></ns0:Velocity>`),
  );
  clock.now = 1000;
  expect(camera.position().pan).toBeCloseTo(0.25);
  expect(camera.moving()).toBe(true);
  await call(camera, "tptz", "Stop", ptzInner("<ns0:PanTilt>true</ns0:PanTilt>"));
  clock.now = 3000;
  expect(camera.position().pan).toBeCloseTo(0.25);
  expect(camera.moving()).toBe(false);

  // Timeout が来たら止まる
  await call(
    camera,
    "tptz",
    "ContinuousMove",
    ptzInner(
      `<ns0:Velocity><tt:PanTilt x="0" y="-1"/></ns0:Velocity><ns0:Timeout>PT0.5S</ns0:Timeout>`,
    ),
  );
  clock.now = 10_000;
  expect(camera.position().tilt).toBeCloseTo(-0.25);
  expect(camera.moving()).toBe(false);

  // 端で止まる
  await call(
    camera,
    "tptz",
    "ContinuousMove",
    ptzInner(
      `<ns0:Velocity><tt:PanTilt x="1" y="0"/></ns0:Velocity><ns0:Timeout>PT60S</ns0:Timeout>`,
    ),
  );
  clock.now = 70_000;
  expect(camera.position().pan).toBe(1);
});

test("無い profile への頼みは NoProfile、持たない操作は ActionNotSupported で断る", async () => {
  const { camera } = await start();
  const noProfile = await call(
    camera,
    "tptz",
    "GetStatus",
    "<ns0:ProfileToken>nope</ns0:ProfileToken>",
  );
  expect(noProfile.status).toBe(400);
  expect(faultSubcodes(noProfile.body)).toEqual(["ter:InvalidArgVal", "ter:NoProfile"]);

  const unsupported = await call(camera, "trt", "GetSnapshotUri", ptzInner(""));
  expect(unsupported.status).toBe(500);
  expect(faultSubcodes(unsupported.body)).toEqual(["ter:ActionNotSupported"]);
});

/** /video.y4m から、頭の行と、こまを count 枚読む。 */
async function readY4m(camera: FakeOnvifCamera, count: number) {
  const res = await fetch(`${camera.url}/video.y4m`);
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  let buffer = new Uint8Array(0);
  const frameSize = camera.picture.frameSize + "FRAME\n".length;
  let headerLength = -1;
  while (true) {
    if (headerLength < 0) headerLength = buffer.indexOf(0x0a) + 1 || -1;
    if (headerLength > 0 && buffer.length >= headerLength + frameSize * count) break;
    const { value, done } = await reader.read();
    if (done) throw new Error("映像が途中で終わった");
    const next = new Uint8Array(buffer.length + value.length);
    next.set(buffer);
    next.set(value, buffer.length);
    buffer = next;
  }
  await reader.cancel();
  const header = new TextDecoder().decode(buffer.subarray(0, headerLength));
  const frames = Array.from({ length: count }, (_, i) => {
    const start = headerLength + i * frameSize;
    return {
      marker: new TextDecoder().decode(buffer.subarray(start, start + 6)),
      pixels: buffer.subarray(start + 6, start + frameSize),
    };
  });
  return { header, frames };
}

test("映像は y4m（頭の行と、FRAME と YUV 4:2:0 の 1 こま）で、時と共に変わる", async () => {
  const { camera } = await start({ fps: 10, now: () => performance.now() });
  const startedAt = performance.now();
  const { header, frames } = await readY4m(camera, 4);
  // 時刻に合わせて流す（4 こまに、300ms ほど）
  expect(performance.now() - startedAt).toBeGreaterThan(250);
  expect(header).toBe("YUV4MPEG2 W320 H180 F10:1 Ip A1:1 C420jpeg\n");
  for (const frame of frames) {
    expect(frame.marker).toBe("FRAME\n");
    expect(frame.pixels.length).toBe(320 * 180 * 1.5);
  }
  const first = frames[0]?.pixels as Uint8Array;
  const last = frames[3]?.pixels as Uint8Array;
  expect(Buffer.compare(first, last)).not.toBe(0);
});

test("パンを変えると、見晴らしの切り出す所が変わる", async () => {
  const { camera } = await start();
  const picture = camera.picture;
  const at = (pan: number, tilt: number) => picture.viewport({ pan, tilt });
  expect(at(-1, 1)).toEqual({ left: 0, top: 0 });
  expect(at(0, 0)).toEqual({ left: 320, top: 180 });
  expect(at(1, -1)).toEqual({ left: 640, top: 360 });
  // パン 0.1 は、こまの幅の 1/10（右へ）。チルト +0.1 は、上へ
  expect(at(0.1, 0).left - at(0, 0).left).toBe(32);
  expect(at(0, 0.1).top - at(0, 0).top).toBe(-18);

  // 同じ時刻でも、向きが違えば、こまの中身（帯の外）が違う
  const time = Date.UTC(2026, 0, 1);
  const y = (frame: Uint8Array) => frame.subarray(0, 320 * 120);
  const center = picture.frame({ pan: 0, tilt: 0, moving: false }, time);
  const right = picture.frame({ pan: 0.1, tilt: 0, moving: false }, time);
  const again = picture.frame({ pan: 0, tilt: 0, moving: false }, time);
  expect(Buffer.compare(y(center), y(again))).toBe(0);
  expect(Buffer.compare(y(center), y(right))).not.toBe(0);
});

test("/position は、今の向きを返す", async () => {
  const { camera, clock } = await start({ maxSpeed: 1 });
  await call(
    camera,
    "tptz",
    "AbsoluteMove",
    ptzInner(`<ns0:Position><tt:PanTilt x="0.5" y="0.25"/></ns0:Position>`),
  );
  clock.now = 10_000;
  const res = await fetch(`${camera.url}/position`);
  expect(await res.json()).toEqual({ pan: 0.5, tilt: 0.25, moving: false });
});
