// カメラの映像を、Home Assistant（go2rtc）から WebRTC で受けて、<video> に映す。
// つなぎの取り次ぎ（offer / answer / 候補）は api がする（画面は HA に触らない）。映像は、HA から、この画面へ直に流れる。
// 受けるのは映像と、カメラに音があれば音（こちらからは送らない）。家の LAN の中だけでつなぐので、STUN・TURN は使わない。
import { CameraSignalReader, type IceCandidate } from "@comu/shared";
import { ApiError } from "../api";

export type CameraPlayState =
  | { kind: "connecting" }
  | { kind: "playing" }
  /** 映像が止まった（HA が終えた・つながりが切れた） */
  | { kind: "ended" }
  /** この画面では映せない（WebRTC が無い） */
  | { kind: "unsupported" }
  /** 始められなかった（api・HA が断った、映像の道がつながらなかった） */
  | { kind: "failed"; error: unknown };

export type CameraPlayer = {
  /** offer を送って、答えの流れを開く（止める時は signal を abort する） */
  open: (offer: string, signal: AbortSignal) => Promise<ReadableStream<Uint8Array>>;
  video: HTMLVideoElement;
  onState: (state: CameraPlayState) => void;
  /** カメラの音が届いたか（届いた時に true。音の無いカメラ・HA が音を出さない時は、呼ばれない）。 */
  onAudio?: (audio: boolean) => void;
};

/** 自分の ICE の候補を集めるのを待つ長さ。家の LAN の中では、すぐに集まる */
const GATHER_MS = 2_000;
/** answer を受けてから、映り始めるまでを待つ長さ */
const CONNECT_MS = 20_000;

/** WebRTC が使えるか。 */
export function canPlayCameras(): boolean {
  return typeof RTCPeerConnection !== "undefined";
}

/** 映し始める。返る関数を呼ぶと、止める。 */
export function playCamera({ open, video, onState, onAudio }: CameraPlayer): () => void {
  const abort = new AbortController();
  let stopped = false;
  let state: CameraPlayState["kind"] = "connecting";
  const report = (next: CameraPlayState) => {
    if (stopped || state === "ended" || state === "failed") return;
    state = next.kind;
    onState(next);
  };
  /** 終わった。映り始めた後なら「止まった」、前なら「始められなかった」 */
  const finish = (code: string) => {
    if (state === "playing") report({ kind: "ended" });
    else report({ kind: "failed", error: new ApiError(code, 0) });
    abort.abort();
    pc?.close();
  };

  let pc: RTCPeerConnection | null = null;
  let connectTimer: ReturnType<typeof setTimeout> | undefined;

  const onPlaying = () => {
    if (video.videoWidth > 0) {
      clearTimeout(connectTimer);
      report({ kind: "playing" });
    }
  };
  video.addEventListener("playing", onPlaying);
  video.addEventListener("resize", onPlaying);

  void (async () => {
    if (!canPlayCameras()) {
      report({ kind: "unsupported" });
      return;
    }
    report({ kind: "connecting" });
    const peer = new RTCPeerConnection({ iceServers: [] });
    pc = peer;
    peer.addTransceiver("video", { direction: "recvonly" });
    // 音も尋ねる（受けるだけ）。カメラに音が無ければ、HA（go2rtc）は、この枠に何も載せない
    peer.addTransceiver("audio", { direction: "recvonly" });
    peer.addEventListener("track", (event) => {
      // 映像と音は、別々に届く。1 つの流れにまとめて、同じ <video> で鳴らす（後から来た物で、前の物を消さない）
      const before = video.srcObject instanceof MediaStream ? video.srcObject.getTracks() : [];
      video.srcObject = new MediaStream([...before, event.track]);
      void video.play().catch(() => {});
      if (event.track.kind === "audio" && !stopped) onAudio?.(true);
    });
    peer.addEventListener("connectionstatechange", () => {
      if (peer.connectionState === "failed") finish("camera_unreachable");
    });

    let stream: ReadableStream<Uint8Array>;
    try {
      await peer.setLocalDescription(await peer.createOffer());
      await gathered(peer, GATHER_MS);
      const offer = peer.localDescription?.sdp;
      if (offer === undefined) throw new ApiError("camera_stream_failed", 0);
      stream = await open(offer, abort.signal);
    } catch (error) {
      if (!abort.signal.aborted) report({ kind: "failed", error });
      peer.close();
      return;
    }

    const reader = stream.getReader();
    const signals = new CameraSignalReader();
    const decoder = new TextDecoder();
    /** answer より先に来た候補は、answer を入れてから足す */
    let early: IceCandidate[] | null = [];
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const signal of signals.push(decoder.decode(value, { stream: true }))) {
          if (signal.type === "answer") {
            await peer.setRemoteDescription({ type: "answer", sdp: signal.answer });
            for (const candidate of early ?? []) await addCandidate(peer, candidate);
            early = null;
            connectTimer = setTimeout(() => finish("camera_unreachable"), CONNECT_MS);
          } else if (signal.type === "candidate") {
            if (early === null) await addCandidate(peer, signal.candidate);
            else early.push(signal.candidate);
          } else {
            finish(signal.code === "webrtc_offer_failed" ? "camera_stream_failed" : signal.code);
            return;
          }
        }
      }
      // api が流れを閉じた（api が止まった）。HA の側のつなぎも閉じている
      finish("camera_stream_failed");
    } catch {
      // 止めた後なら、もう言ってある
      if (!abort.signal.aborted) finish("camera_stream_failed");
    }
  })();

  return () => {
    stopped = true;
    clearTimeout(connectTimer);
    abort.abort();
    pc?.close();
    video.removeEventListener("playing", onPlaying);
    video.removeEventListener("resize", onPlaying);
    video.srcObject = null;
  };
}

/** 自分の ICE の候補を集め終わるまで（か、`ms` まで）待つ。集めた候補は、offer の SDP に入る。 */
function gathered(peer: RTCPeerConnection, ms: number): Promise<void> {
  if (peer.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      peer.removeEventListener("icegatheringstatechange", check);
      resolve();
    };
    const check = () => {
      if (peer.iceGatheringState === "complete") done();
    };
    const timer = setTimeout(done, ms);
    peer.addEventListener("icegatheringstatechange", check);
  });
}

/** HA の候補を足す。sdpMid も sdpMLineIndex も無い候補は、初めの映像の物とみなす（HA の画面と同じ）。読めない候補は飛ばす。 */
async function addCandidate(peer: RTCPeerConnection, candidate: IceCandidate): Promise<void> {
  const noPlace = candidate.sdpMid == null && candidate.sdpMLineIndex == null;
  try {
    await peer.addIceCandidate({
      candidate: candidate.candidate,
      sdpMid: noPlace ? "0" : candidate.sdpMid,
      sdpMLineIndex: candidate.sdpMLineIndex,
      usernameFragment: candidate.usernameFragment,
    });
  } catch {
    // 飛ばす
  }
}
