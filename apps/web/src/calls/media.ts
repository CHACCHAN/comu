// 通話の映像と音声（LiveKit）。1 回の通話につき、1 つ開いて、終わったら閉じる。
// 画面には「いまの様子」（`MediaSnapshot`）だけを渡す。LiveKit の型は、ここから外へ出さない。
import type { CallMedia } from "@comu/shared";
import { DisconnectReason, type RemoteParticipant, Room, RoomEvent, Track } from "livekit-client";

/** `<video>`・`<audio>` につなげる映像・音声。 */
export type Attachable = {
  attach: (element: HTMLMediaElement) => unknown;
  detach: (element: HTMLMediaElement) => unknown;
};

/**
 * 自分のマイク・カメラの様子。
 * `starting` は入れている途中、`unavailable` は使えない（許可されていない・付いていない）。
 */
export type InputState = "starting" | "on" | "off" | "unavailable";

/**
 * LiveKit との接続の様子。どちらも、もう戻らない:
 *   `closed` は、サーバーが部屋を閉じた・この画面を部屋から出した（通話が終わった。故障ではない）
 *   `lost` は、つなぎ直せなかった
 */
export type MediaLink = "connecting" | "connected" | "reconnecting" | "closed" | "lost";

export type RemoteMedia = {
  /** 通話の中の 1 人の id（`CallParticipant.id`）。 */
  id: string;
  video: Attachable | null;
  audio: Attachable | null;
  micOn: boolean;
  cameraOn: boolean;
  /** いま声が出ている（LiveKit が、音の大きさから決める）。画面の印にだけ使う。 */
  speaking: boolean;
};

export type MediaSnapshot = {
  link: MediaLink;
  /** ブラウザが、人が触るまで音を出させない状態。`startAudio` を、押した時に呼ぶ。 */
  audioBlocked: boolean;
  /** 自分の音声・カメラを送れる通話か（放送を受ける側は false）。 */
  canPublish: boolean;
  mic: InputState;
  camera: InputState;
  /** 自分のカメラの映像（カメラが入っている時だけ）。 */
  preview: Attachable | null;
  /** 自分の声が、相手に届いている（マイクが音を拾っている）。画面の印にだけ使う。 */
  speaking: boolean;
  remotes: RemoteMedia[];
};

export type MediaSession = {
  getSnapshot: () => MediaSnapshot;
  subscribe: (listener: () => void) => () => void;
  setMic: (on: boolean) => Promise<void>;
  setCamera: (on: boolean) => Promise<void>;
  /** 止められている音を出す。人が押した時（その場）に呼ぶ。 */
  startAudio: () => Promise<void>;
  /** 切って、カメラとマイクを放す。 */
  close: () => void;
};

/** 変わった時に、様子を作り直す合図。 */
const REFRESH_ON = [
  RoomEvent.ParticipantConnected,
  RoomEvent.ParticipantDisconnected,
  RoomEvent.TrackPublished,
  RoomEvent.TrackUnpublished,
  RoomEvent.TrackSubscribed,
  RoomEvent.TrackUnsubscribed,
  RoomEvent.TrackMuted,
  RoomEvent.TrackUnmuted,
  RoomEvent.LocalTrackPublished,
  RoomEvent.LocalTrackUnpublished,
  RoomEvent.AudioPlaybackStatusChanged,
] as const;

function remoteOf(participant: RemoteParticipant): RemoteMedia {
  const camera = participant.getTrackPublication(Track.Source.Camera);
  const mic = participant.getTrackPublication(Track.Source.Microphone);
  return {
    id: participant.identity,
    video: camera?.track && !camera.isMuted ? camera.track : null,
    audio: mic?.track ?? null,
    micOn: participant.isMicrophoneEnabled,
    cameraOn: participant.isCameraEnabled,
    speaking: participant.isSpeaking,
  };
}

/** LiveKit の部屋に入る。カメラとマイクが使えなくても、見る・聞くだけで入る。 */
export function openMediaSession(media: CallMedia): MediaSession {
  if (import.meta.env.DEV && media.url.startsWith("preview:")) {
    // 見た目を確かめる道具（e2e/design-preview）のための、作り物の相手。本番のビルドには入らない
    return lazySession(import("./preview-media").then((m) => m.openPreviewSession(media)));
  }

  const room = new Room({ adaptiveStream: true, dynacast: true });
  const listeners = new Set<() => void>();
  let closed = false;
  let link: MediaLink = "connecting";
  let mic: InputState = media.canPublish ? "starting" : "off";
  let camera: InputState = media.canPublish ? "starting" : "off";

  const build = (): MediaSnapshot => ({
    link,
    audioBlocked: link !== "connecting" && !room.canPlaybackAudio,
    canPublish: media.canPublish,
    mic,
    camera,
    preview:
      camera === "on"
        ? (room.localParticipant.getTrackPublication(Track.Source.Camera)?.track ?? null)
        : null,
    speaking: mic === "on" && room.localParticipant.isSpeaking,
    remotes: [...room.remoteParticipants.values()].map(remoteOf),
  });
  let snapshot = build();

  const refresh = () => {
    if (closed) return;
    snapshot = build();
    for (const listener of listeners) listener();
  };

  const setLink = (next: MediaLink) => {
    if (closed || link === "lost" || link === "closed") return;
    link = next;
    refresh();
  };

  for (const event of REFRESH_ON) room.on(event, refresh);
  // 声が出ている人が変わった時だけ、様子を作り直す（音の大きさが変わるたびには、作り直さない）
  let speakers = "";
  room.on(RoomEvent.ActiveSpeakersChanged, (active) => {
    const next = active
      .map((participant) => participant.identity)
      .sort()
      .join(" ");
    if (next === speakers) return;
    speakers = next;
    refresh();
  });
  room
    .on(RoomEvent.Reconnecting, () => setLink("reconnecting"))
    .on(RoomEvent.SignalReconnecting, () => setLink("reconnecting"))
    .on(RoomEvent.Reconnected, () => setLink("connected"))
    .on(RoomEvent.Disconnected, (reason) =>
      setLink(
        reason === DisconnectReason.ROOM_DELETED || reason === DisconnectReason.PARTICIPANT_REMOVED
          ? "closed"
          : "lost",
      ),
    );

  /** マイクかカメラを入れる・切る。入れられなければ「使えない」にして、通話は続ける。 */
  const setInput = async (kind: "mic" | "camera", on: boolean) => {
    if (closed || !media.canPublish) return;
    if (link === "connecting" || link === "lost" || link === "closed") return;
    try {
      if (kind === "mic") await room.localParticipant.setMicrophoneEnabled(on);
      else await room.localParticipant.setCameraEnabled(on);
      if (kind === "mic") mic = on ? "on" : "off";
      else camera = on ? "on" : "off";
    } catch {
      if (kind === "mic") mic = "unavailable";
      else camera = "unavailable";
    }
    refresh();
  };

  const connect = async () => {
    try {
      await room.connect(media.url, media.token);
    } catch {
      setLink("lost");
      return;
    }
    if (closed) {
      void room.disconnect();
      return;
    }
    setLink("connected");
    if (!media.canPublish) return;
    try {
      // まず両方を一緒に入れる（許可を尋ねる画面が、1 度で済む）
      await room.localParticipant.enableCameraAndMicrophone();
      mic = "on";
      camera = "on";
      refresh();
    } catch {
      // どちらかが使えない。使える方だけでも入れる
      await Promise.all([setInput("mic", true), setInput("camera", true)]);
    }
  };
  void connect();

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setMic: (on) => setInput("mic", on),
    setCamera: (on) => setInput("camera", on),
    startAudio: async () => {
      await room.startAudio().catch(() => {});
      refresh();
    },
    close: () => {
      if (closed) return;
      closed = true;
      listeners.clear();
      void room.disconnect();
    },
  };
}

const PENDING: MediaSnapshot = {
  link: "connecting",
  audioBlocked: false,
  canPublish: false,
  mic: "off",
  camera: "off",
  preview: null,
  speaking: false,
  remotes: [],
};

/** あとから届く `MediaSession` を、すぐ使える形にする。 */
function lazySession(loading: Promise<MediaSession>): MediaSession {
  const listeners = new Set<() => void>();
  let inner: MediaSession | null = null;
  let closed = false;
  void loading.then((session) => {
    if (closed) {
      session.close();
      return;
    }
    inner = session;
    session.subscribe(() => {
      for (const listener of listeners) listener();
    });
    for (const listener of listeners) listener();
  });
  return {
    getSnapshot: () => inner?.getSnapshot() ?? PENDING,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setMic: async (on) => inner?.setMic(on),
    setCamera: async (on) => inner?.setCamera(on),
    startAudio: async () => inner?.startAudio(),
    close: () => {
      closed = true;
      listeners.clear();
      inner?.close();
    },
  };
}
