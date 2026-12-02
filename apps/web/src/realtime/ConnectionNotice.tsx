import { Callout } from "../ui/Callout";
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
    <Callout
      role="status"
      tone="lamp"
      className={cx("animate-pop", className)}
      // 灯りの色の丸の中で、つなぎ直している印が回る
      badge={<Spinner className="size-6" />}
      // 言葉の切れ目でだけ折り返す（狭い所でも「いませ／ん」と切らない）
      title={
        <>
          <span className="inline-block">サーバーと</span>
          <span className="inline-block">
            <span className="inline-block">つながって</span>
            <span className="inline-block">いません。</span>
          </span>
        </>
      }
      detail={
        <span>
          <span className="inline-block">つなぎ直して</span>
          <span className="inline-block">います。</span>
        </span>
      }
    />
  );
}
