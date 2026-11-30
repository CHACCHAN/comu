import type { Camera } from "@comu/shared";
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "../messages";
import { openCameraWebRtc } from "../queries";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { CameraIcon } from "../ui/icons";
import { Spinner } from "../ui/Spinner";
import { type CameraPlayState, playCamera } from "./webrtc";

/**
 * カメラの映像（いまの様子）。開いている間だけ、Home Assistant から WebRTC で映像を受けて映す（閉じると、止める）。
 * 画面が裏に回った時（スマホで、ほかのアプリにした時など）も止め、戻ったら、また映す。
 * HA でカメラが使えない間は、つながず、そのことを出す（使えるようになったら、自分で映し始める）。
 * 映像が止まった・つながらない時は、そのことと「もう一度」を出す。音は出さない（カメラの音は、受けていない）。
 */
export function CameraView({ camera }: { camera: Camera }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraPlayState>({ kind: "connecting" });
  const [attempt, setAttempt] = useState(0);
  const visible = useVisible();

  // biome-ignore lint/correctness/useExhaustiveDependencies: 「もう一度」（attempt）で、開き直す
  useEffect(() => {
    const target = video.current;
    if (target === null || !visible || !camera.available) return;
    return playCamera({
      video: target,
      open: (offer, signal) => openCameraWebRtc(camera.id, offer, signal),
      onState: setState,
    });
  }, [camera.id, camera.available, visible, attempt]);

  const playing = camera.available && state.kind === "playing";
  return (
    <figure
      aria-label={`カメラ「${camera.name}」`}
      className="relative aspect-video w-full overflow-hidden rounded-md bg-night"
    >
      <video
        ref={video}
        aria-label={`カメラ「${camera.name}」の映像`}
        muted
        playsInline
        autoPlay
        disablePictureInPicture
        className={cx(
          "absolute inset-0 size-full object-contain transition-opacity duration-300",
          playing ? "opacity-100" : "opacity-0",
        )}
      />
      <figcaption className="absolute top-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-2 rounded-full bg-surface/90 py-1 pr-3 pl-2 font-display text-sm font-extrabold text-ink">
        {playing ? (
          // 灯りの橙＝つながっている
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-lamp" />
        ) : (
          <CameraIcon className="size-4 shrink-0" />
        )}
        <span className="truncate">{camera.name}</span>
        {playing && <span className="shrink-0 text-ink-soft">いま</span>}
      </figcaption>
      {!playing && (
        <div
          role="status"
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center text-on-night"
        >
          {camera.available ? (
            <StatusText state={state} />
          ) : (
            <span className="max-w-md">
              いまは映せません（Home Assistant で、このカメラが使えません）。
            </span>
          )}
          {camera.available && (state.kind === "ended" || state.kind === "failed") && (
            <Button onClick={() => setAttempt((count) => count + 1)}>もう一度</Button>
          )}
        </div>
      )}
    </figure>
  );
}

function StatusText({ state }: { state: CameraPlayState }) {
  switch (state.kind) {
    case "connecting":
    case "playing":
      return (
        <span className="flex items-center gap-2">
          <Spinner />
          カメラにつないでいます…
        </span>
      );
    case "ended":
      return <span>映像が止まりました。</span>;
    case "unsupported":
      return <span>この画面では、このカメラの映像を映せません。</span>;
    case "failed":
      return <span className="max-w-md">{errorMessage(state.error)}</span>;
  }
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
