// 開発と試験のための、作り物の ONVIF のカメラ（Tapo のような、首を振れるカメラの代わり）。本番では使わない。
// Home Assistant の ONVIF の連携が、本物のカメラと同じように足せて、パン・チルトを動かせる所までを持つ。
//
//   POST /onvif/*      ONVIF（SOAP 1.2）。機器・映像の配信・パン/チルトの 3 つのサービス。認証は WS-Security の
//                      UsernameToken（PasswordDigest）。XAddr は、頼みの Host から作る（どの名前で来ても合うように）
//   GET  /video.y4m    映像（YUV4MPEG2。終わらない）。見晴らしの、いま向いている所。go2rtc の ffmpeg が H.264 にする
//   GET  /position     いまの向き（JSON。確かめるための物）
//
// 依存は持たない（Bun と node: だけ）。compose では、このディレクトリだけを入れた素の Bun のイメージで動く。
import { answer, type DeviceInfo, type OnvifContext, PRE_AUTH, XADDR } from "./onvif";
import { PanTilt, type Vector } from "./pan-tilt";
import { Picture, Y4M_FRAME_HEADER, y4mHeader } from "./picture";
import {
  envelope,
  notAuthorized,
  SoapFault,
  type SoapReply,
  usernameToken,
  verifyToken,
} from "./soap";
import { child, parseXml } from "./xml";

export { PROFILE_TOKEN } from "./onvif";
export type { Vector } from "./pan-tilt";
export { passwordDigest } from "./soap";

export type FakeOnvifCameraOptions = {
  /** 0 なら空いている所 */
  port?: number;
  /** 省けば 127.0.0.1 */
  hostname?: string;
  /** ONVIF のアカウント。両方とも空なら、認証しない */
  username: string;
  password: string;
  /** GetStreamUri が返す URL。省けば、このカメラの /video.y4m */
  streamUri?: string;
  /** 映像の大きさ（偶数）と、1 秒のこま数 */
  width?: number;
  height?: number;
  fps?: number;
  /** 映像の配信の設定（profile）の名前。Tapo は mainStream */
  profileName?: string;
  device?: Partial<DeviceInfo>;
  /** いちばん速い時に、1 秒で回る量（-1〜1 の空間で）。省けば 0.5（端から端まで 4 秒） */
  maxSpeed?: number;
  /** ContinuousMove に Timeout が無い時に、回り続ける長さ（ms）。省けば 10 秒 */
  defaultTimeoutMs?: number;
  /** パン・チルトの時計（ms）。試験で、時を進めるために差し替える */
  now?: () => number;
  /** 起きたことを知らせる（ONVIF の操作など。パスワードは渡さない） */
  log?: (message: string) => void;
};

export type FakeOnvifCamera = {
  url: string;
  port: number;
  position(): Vector;
  moving(): boolean;
  picture: Picture;
  stop(): Promise<void>;
};

const DEFAULT_DEVICE: DeviceInfo = {
  name: "comu fake camera",
  manufacturer: "comu",
  model: "Fake PTZ",
  firmwareVersion: "1.0.0",
  serialNumber: "COMU-FAKE-0001",
  hardwareId: "comu-fake-ptz",
  mac: "02:00:00:c0:00:01",
  hostname: "comu-fake-camera",
};

export async function startFakeOnvifCamera(
  options: FakeOnvifCameraOptions,
): Promise<FakeOnvifCamera> {
  const width = options.width ?? 640;
  const height = options.height ?? 360;
  const fps = options.fps ?? 10;
  const log = options.log ?? (() => {});
  const info: DeviceInfo = { ...DEFAULT_DEVICE, ...options.device };
  const ptz = new PanTilt({
    maxSpeed: options.maxSpeed ?? 0.5,
    now: options.now ?? (() => performance.now()),
  });
  const picture = new Picture({ width, height });
  const auth = options.username !== "" || options.password !== "";

  function context(request: Request, note: (detail: string) => void): OnvifContext {
    const base = `http://${new URL(request.url).host}`;
    return {
      info,
      base,
      streamUri: options.streamUri ?? `${base}/video.y4m`,
      width,
      height,
      fps,
      profileName: options.profileName ?? "mainStream",
      ptz,
      defaultTimeoutMs: options.defaultTimeoutMs ?? 10_000,
      note,
    };
  }

  function soap(request: Request, source: string): SoapReply {
    try {
      let root: ReturnType<typeof parseXml>;
      try {
        root = parseXml(source);
      } catch (error) {
        throw new SoapFault("Sender", ["WellFormed"], `${(error as Error).message}`);
      }
      const operation = child(root, "Body")?.children[0];
      if (root.local !== "Envelope" || operation === undefined) {
        throw new SoapFault("Sender", ["InvalidArgVal"], "SOAP の Body に操作が無い");
      }
      const key = `${operation.ns}#${operation.local}`;
      if (auth && !PRE_AUTH.has(key)) {
        const token = usernameToken(root);
        if (token === null || !verifyToken(token, options.username, options.password)) {
          log(
            `${operation.local}: 認証できない（${token === null ? "認証が無い" : "利用者かパスワードが違う"}）`,
          );
          throw notAuthorized();
        }
      }
      let detail = "";
      const body = answer(
        context(request, (text) => {
          detail = text;
        }),
        operation,
      );
      log(detail === "" ? operation.local : `${operation.local}: ${detail}`);
      return { status: 200, body: envelope(body) };
    } catch (error) {
      if (error instanceof SoapFault) return error.reply();
      log(`誤り: ${(error as Error).message}`);
      return new SoapFault("Receiver", [], "Internal error").reply();
    }
  }

  const server = Bun.serve({
    port: options.port ?? 0,
    hostname: options.hostname ?? "127.0.0.1",
    // 映像は終わらないので、静かな時間で切らない
    idleTimeout: 0,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      if (request.method === "POST" && Object.values(XADDR).includes(pathname)) {
        const reply = soap(request, await request.text());
        return new Response(reply.body, {
          status: reply.status,
          headers: { "Content-Type": "application/soap+xml; charset=utf-8" },
        });
      }
      if (request.method === "GET" && pathname === "/video.y4m") {
        log("映像を流し始めました");
        return new Response(videoStream(picture, fps, ptz, log), {
          headers: { "Content-Type": "video/x-yuv4mpeg", "Cache-Control": "no-store" },
        });
      }
      if (request.method === "GET" && pathname === "/position") {
        return Response.json({ ...ptz.position(), moving: ptz.moving() });
      }
      return new Response("Not Found", { status: 404 });
    },
  });

  const port = server.port ?? 0;
  const shownHost = server.hostname === "0.0.0.0" ? "127.0.0.1" : server.hostname;
  return {
    url: `http://${shownHost}:${port}`,
    port,
    position: () => ptz.position(),
    moving: () => ptz.moving(),
    picture,
    stop: async () => {
      await server.stop(true);
    },
  };
}

/**
 * y4m の、終わらない流れ。こまは、時刻に合わせて作る（受ける側が遅れたら、こまを飛ばして今に合わせる）。
 * 初めの塊は、頭の行と 1 こま目（受ける側が、すぐに形を読めるように）。
 */
function videoStream(picture: Picture, fps: number, ptz: PanTilt, log: (m: string) => void) {
  const interval = 1000 / fps;
  const encoder = new TextEncoder();
  const frameHeader = encoder.encode(Y4M_FRAME_HEADER);
  let next = performance.now();
  let first = true;
  const render = () => {
    const view = { ...ptz.position(), moving: ptz.moving() };
    const frame = picture.frame(view, Date.now());
    const head = first ? encoder.encode(y4mHeader(picture.width, picture.height, fps)) : undefined;
    first = false;
    const chunk = new Uint8Array((head?.length ?? 0) + frameHeader.length + frame.length);
    if (head) chunk.set(head, 0);
    chunk.set(frameHeader, head?.length ?? 0);
    chunk.set(frame, (head?.length ?? 0) + frameHeader.length);
    return chunk;
  };
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        const now = performance.now();
        // 1 秒より遅れたら、今に合わせる（遅れを取り戻そうと、まとめて流さない）
        if (now - next > 1000) next = now;
        if (next > now) await Bun.sleep(next - now);
        next += interval;
        controller.enqueue(render());
      },
      cancel() {
        log("映像を止めました（見る側が切った）");
      },
    },
    { highWaterMark: 1 },
  );
}
