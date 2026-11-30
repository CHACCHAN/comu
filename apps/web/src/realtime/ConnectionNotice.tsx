import { cx } from "../ui/cx";
import { Spinner } from "../ui/Spinner";
import { useConnectionLost } from "./RealtimeProvider";

/**
 * サーバーとの接続が切れたままの時に出す知らせ。つながり直したら、すぐに消える（消える動きは付けない）。
 * 失敗ではなく「いま直している」ことなので、赤ではなく灯りの色で出す。大きな一言と、うすい字の一言だけ。
 * 読み上げでは、つなげて「サーバーとつながっていません。つなぎ直しています。」と読む。
 */
export function ConnectionNotice({ className }: { className?: string }) {
  const lost = useConnectionLost();
  if (!lost) return null;
  return (
    <div
      role="status"
      className={cx(
        "flex animate-pop items-center gap-3.5 rounded-md border-[0.12rem] border-lamp bg-lamp-wash py-3 pr-5 pl-3",
        // 細い面（ホームの「いまの様子」の列）では、印を上に、字をまん中に
        "[@container_(max-width:17rem)]:flex-col [@container_(max-width:17rem)]:p-4 [@container_(max-width:17rem)]:text-center",
        className,
      )}
    >
      {/* 灯りの色の丸の中で、つなぎ直している印が回る */}
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-lamp text-on-lamp">
        <Spinner className="size-6" />
      </span>
      {/* 言葉の切れ目でだけ折り返す（狭い所でも「いませ／ん」と切らない） */}
      <span className="flex min-w-0 flex-col leading-snug">
        <span className="font-display text-xl font-extrabold">
          <span className="inline-block">サーバーと</span>
          <span className="inline-block">つながって</span>
          <span className="inline-block">いません。</span>
        </span>
        <span className="text-lg text-ink-soft">
          <span className="inline-block">つなぎ直して</span>
          <span className="inline-block">います。</span>
        </span>
      </span>
    </div>
  );
}
