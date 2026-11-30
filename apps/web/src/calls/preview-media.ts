// 見た目を確かめる道具（e2e/design-preview）のための、作り物の映像と音声。
// LiveKit にはつながず、相手の映像は、その場で描いた絵を流す。開発の時だけ読み込まれ、本番のビルドには入らない。
//
// 相手の様子は、`CallMedia.token` に JSON で書く:
//   { "remotes": [{ "id": "<CallParticipant.id>", "camera": true, "mic": true, "speaking": false }],
//     "link": "connected", "audioBlocked": false, "mic": "on", "camera": "on", "speaking": false,
//     "closeAfter": 2500 }
// `closeAfter` を書くと、つないでから、その長さ（ミリ秒）で、サーバーが部屋を閉じたことにする（終わった知らせを撮る）。
import type { CallMedia } from "@comu/shared";
import type {
  Attachable,
  InputState,
  MediaLink,
  MediaSession,
  MediaSnapshot,
  RemoteMedia,
} from "./media";

type Script = {
  remotes?: Array<{ id: string; camera?: boolean; mic?: boolean; speaking?: boolean }>;
  link?: MediaLink;
  audioBlocked?: boolean;
  mic?: InputState;
  camera?: InputState;
  speaking?: boolean;
  closeAfter?: number;
};

/** 部屋の中に人がいるような絵を、ゆっくり動かして流す。`hue` で、部屋ごとに色を変える。 */
function paintedStream(hue: number): Attachable {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  const draw = (t: number) => {
    if (!ctx) return;
    const wall = ctx.createLinearGradient(0, 0, 0, 480);
    wall.addColorStop(0, `hsl(${hue} 28% 78%)`);
    wall.addColorStop(1, `hsl(${hue} 24% 58%)`);
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, 640, 480);
    ctx.fillStyle = `hsl(${hue} 30% 88%)`;
    ctx.fillRect(420, 60, 150, 170);
    ctx.fillStyle = `hsl(${hue} 18% 42%)`;
    ctx.fillRect(0, 380, 640, 100);
    const sway = Math.sin(t / 900) * 12;
    ctx.fillStyle = `hsl(${(hue + 200) % 360} 30% 30%)`;
    ctx.beginPath();
    ctx.ellipse(300 + sway, 470, 150, 170, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "hsl(28 45% 72%)";
    ctx.beginPath();
    ctx.arc(300 + sway, 235, 78, 0, Math.PI * 2);
    ctx.fill();
  };
  draw(0);
  window.setInterval(() => draw(performance.now()), 100);
  const stream = canvas.captureStream(10);
  return {
    attach: (element) => {
      element.srcObject = stream;
      void element.play().catch(() => {});
    },
    detach: (element) => {
      element.srcObject = null;
    },
  };
}

export function openPreviewSession(media: CallMedia): MediaSession {
  let script: Script = {};
  try {
    script = JSON.parse(media.token) as Script;
  } catch {
    // 書いていなければ、相手のいない通話として出す
  }
  const remotes: RemoteMedia[] = (script.remotes ?? []).map((remote, index) => ({
    id: remote.id,
    video: remote.camera === false ? null : paintedStream((index * 97 + 24) % 360),
    audio: null,
    cameraOn: remote.camera !== false,
    micOn: remote.mic !== false,
    speaking: remote.speaking === true && remote.mic !== false,
  }));
  const preview = paintedStream(205);
  const listeners = new Set<() => void>();
  let mic: InputState = media.canPublish ? (script.mic ?? "on") : "off";
  let camera: InputState = media.canPublish ? (script.camera ?? "on") : "off";
  let audioBlocked = script.audioBlocked ?? false;
  let link: MediaLink = script.link ?? "connected";

  const build = (): MediaSnapshot => ({
    link,
    audioBlocked,
    canPublish: media.canPublish,
    mic,
    camera,
    preview: camera === "on" ? preview : null,
    speaking: script.speaking === true && mic === "on",
    remotes,
  });
  let snapshot = build();
  const refresh = () => {
    snapshot = build();
    for (const listener of listeners) listener();
  };

  if (script.closeAfter !== undefined) {
    window.setTimeout(() => {
      link = "closed";
      refresh();
    }, script.closeAfter);
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setMic: async (on) => {
      mic = on ? "on" : "off";
      refresh();
    },
    setCamera: async (on) => {
      camera = on ? "on" : "off";
      refresh();
    },
    startAudio: async () => {
      audioBlocked = false;
      refresh();
    },
    close: () => listeners.clear(),
  };
}
