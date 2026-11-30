import { useEffect, useRef } from "react";
import { useNow } from "../use-now";

/** 時計を、分ごとに少しだけずらす幅（rem）。同じ所に出し続けると、画面に跡が残る（焼き付く）。 */
const NUDGES = [0, 0.4, 0.8, 0.4] as const;

/**
 * 暗くしている間の画面。真っ黒な地の右上に、大きな時計だけを出す（`useDimWhenIdle` が、明るさも下げている）。
 * 字は、まぶしくない、あたたかい薄い色（`on-night`）の、細めの丸い字。夜中に見ても、目にやさしい。
 * どこを触っても、元の画面に戻る。その 1 回は戻すだけで、下にあるボタンは押さない
 * （指を離した時に戻す。触った時に戻すと、離した所にあるボタンが押されてしまう）。
 * 動きは付けない（「:」も点滅させない）。時計は、分ごとに少しずつ場所をずらす（焼き付かないように）。
 */
export function DarkScreen({ onWake }: { onWake: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const now = new Date(useNow(5_000));
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const nudge = NUDGES[now.getMinutes() % NUDGES.length] ?? 0;

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="暗くしています。画面に触ると、戻ります"
      onClick={onWake}
      onKeyUp={onWake}
      // Esc では閉じない（キーを離した時に、上の onKeyUp で戻る）
      onCancel={(event) => event.preventDefault()}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-night text-on-night outline-none backdrop:bg-night"
    >
      <time
        dateTime={`${hours}:${minutes}`}
        style={{ top: `${1.5 + nudge}rem`, right: `${1.5 + nudge}rem` }}
        className="absolute mt-[env(safe-area-inset-top)] mr-[env(safe-area-inset-right)] font-display text-6xl font-medium leading-none tracking-[-0.02em] tabular-nums max-md:text-5xl"
      >
        <span className="sr-only">{`${now.getHours()} 時 ${now.getMinutes()} 分`}</span>
        <span aria-hidden="true">
          {hours}
          <span className="px-[0.03em] opacity-60">:</span>
          {minutes}
        </span>
      </time>
    </dialog>
  );
}
