import type { Camera } from "@comu/shared";
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "../messages";
import { openCameraWebRtc } from "../queries";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { RetryIcon } from "../ui/icons";
import { Picture } from "../ui/Picture";
import { WaitingDots } from "../ui/Waiting";
import { type CameraPlayState, playCamera } from "./webrtc";

/**
 * カメラの映像（いまの様子）。開いている間だけ、Home Assistant から WebRTC で映像を受けて映す（閉じると、止める）。
 * 画面が裏に回った時（スマホで、ほかのアプリにした時など）も止め、戻ったら、また映す。
 * HA でカメラが使えない間は、つながず、そのことを出す（使えるようになったら、自分で映し始める）。
 * 映像が止まった・つながらない時は、そのことと「もう一度」を出す。
 * カメラに音があれば、音も受ける。鳴らすのは `sound` の間だけ（初めは鳴らさない。置く側の「音を出す」で鳴らす）。
 * 音が届いたかは `onAudio` で知らせる（つなぎ直すたびに、いったん false）。
 * 映っている間は、映像だけ（印を重ねない）。映っていない間は、映像の窓に、カメラの絵と、大きな 1 言を出す。
 * 大きさは、置く側が決める（横幅いっぱいの 16:9）。窓の中の字と絵は、窓の広さに合わせる（コンテナクエリ）。
 */
export function CameraView({
  camera,
  edgeControls = false,
  sound = false,
  onAudio,
  framed = true,
  className,
}: {
  camera: Camera;
  /** 広い窓で、映像の 4 つの辺に、首振りの矢印が重なる。映っていない時の言葉を、矢印の内側に収める。 */
  edgeControls?: boolean;
  /** カメラの音を鳴らす（音が届いていれば）。 */
  sound?: boolean;
  /** カメラの音が届いたか。 */
  onAudio?: (audio: boolean) => void;
  /**
   * 窓に、自分の丸い角と縁を付けるか。置く側の枠（`CameraStage` → `PageStage`）に、ぴったり入れる時は false
   * （角と縁は、その枠が持つ）。
   */
  framed?: boolean;
  className?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraPlayState>({ kind: "connecting" });
  const [attempt, setAttempt] = useState(0);
  const visible = useVisible();

  // 置く側が渡し直しても、つなぎ直さない（つなぐ時の働きに、いまの物を渡す）
  const reportAudio = useRef(onAudio);
  reportAudio.current = onAudio;

  // biome-ignore lint/correctness/useExhaustiveDependencies: 「もう一度」（attempt）で、開き直す
  useEffect(() => {
    const target = video.current;
    if (target === null || !visible || !camera.available) return;
    reportAudio.current?.(false);
    return playCamera({
      video: target,
      open: (offer, signal) => openCameraWebRtc(camera.id, offer, signal),
      onState: setState,
      onAudio: (audio) => reportAudio.current?.(audio),
    });
  }, [camera.id, camera.available, visible, attempt]);

  // 音を出す・消す（`muted` は、React が付け直さないので、要素に直に入れる）。鳴らし始めは、止まっていれば、また流す
  useEffect(() => {
    const target = video.current;
    if (target === null) return;
    target.muted = !sound;
    if (sound) void target.play().catch(() => {});
  }, [sound]);

  const playing = camera.available && state.kind === "playing";
  const shown = camera.available ? state.kind : "unavailable";
  return (
    <figure
      aria-label={`カメラ「${camera.name}」`}
      className={cx(
        // 映像（16:9）と、映っていない時の言葉を、同じ所に重ねる。言葉が入らない時（狭い画面）は、窓の方が伸びる
        "@container relative grid w-full overflow-hidden bg-well",
        framed && "rounded-card",
        // HA でカメラが使えない間は、つながらない物と同じく、点線の縁
        framed && !camera.available && "border-2 border-line-strong border-dashed",
        className,
      )}
    >
      <video
        ref={video}
        aria-label={`${camera.name}の映像`}
        muted
        playsInline
        autoPlay
        disablePictureInPicture
        className={cx(
          "col-start-1 row-start-1 aspect-video w-full bg-night object-contain transition-opacity duration-300",
          playing ? "opacity-100" : "opacity-0",
        )}
      />
      {!playing && (
        <div
          key={shown}
          role="status"
          className={cx(
            "col-start-1 row-start-1 flex animate-fade flex-col items-center justify-center gap-2 text-center @xl:gap-3",
            "p-3 @xl:p-6",
            edgeControls && "@2xl:p-24",
          )}
        >
          {camera.available ? (
            <PlayStatus state={state} onRetry={() => setAttempt((count) => count + 1)} />
          ) : (
            <Lull title="いまは映せません" reason="Home Assistant で、このカメラが使えません。" />
          )}
        </div>
      )}
    </figure>
  );
}

/** 映すまでの様子と、映せない時。 */
function PlayStatus({ state, onRetry }: { state: CameraPlayState; onRetry: () => void }) {
  switch (state.kind) {
    case "connecting":
    case "playing":
      // カメラの絵がゆっくり浮き沈みし、灯りの点が順に跳ねる（待っている）
      return (
        <>
          <CameraPicture lit />
          <p className="flex items-center gap-3 font-display text-lg font-extrabold @xl:gap-4 @xl:text-3xl">
            <WaitingDots className="size-2.5 @xl:size-3.5" />
            つないでいます
          </p>
        </>
      );
    case "ended":
      return <Lull title="映像が止まりました" onRetry={onRetry} />;
    case "unsupported":
      return <Lull title="映せません" reason="この画面では、このカメラの映像を映せません。" />;
    case "failed":
      return <Lull title="映せませんでした" reason={errorMessage(state.error)} onRetry={onRetry} />;
  }
}

/** 映っていない時の、大きな 1 言と、短い訳（と「もう一度」）。 */
function Lull({
  title,
  reason,
  onRetry,
}: {
  title: string;
  reason?: string;
  onRetry?: () => void;
}) {
  return (
    <>
      {/* 狭い窓で「もう一度」も出す時は、絵を出さない（入らない） */}
      <CameraPicture lit={false} hideWhenSmall={onRetry !== undefined} />
      <p className="font-display text-lg font-extrabold @xl:text-3xl">{title}</p>
      {reason && <p className="max-w-[30em] text-sm text-ink-soft @xl:text-xl">{reason}</p>}
      {onRetry && (
        <Button size="lg" className="mt-1 @xl:mt-2" onClick={onRetry}>
          <RetryIcon />
          もう一度
        </Button>
      )}
    </>
  );
}

/** 窓の中の、カメラの絵（ゆっくり浮き沈みする）。窓の広さに合わせて大きくする。 */
function CameraPicture({ lit, hideWhenSmall = false }: { lit: boolean; hideWhenSmall?: boolean }) {
  return (
    <span aria-hidden="true" className={cx("flex animate-bob", hideWhenSmall && "max-@xl:hidden")}>
      <Picture
        kind="camera"
        lit={lit}
        className="h-12 w-15 @xl:h-20 @xl:w-25 @3xl:h-28 @3xl:w-35"
      />
    </span>
  );
}

/** 画面が見えているか（裏に回ると false）。 */
function useVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState !== "hidden");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}
