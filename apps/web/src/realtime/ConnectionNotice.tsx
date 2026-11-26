import { cx } from "../ui/cx";
import { Spinner } from "../ui/Spinner";
import { useConnectionLost } from "./RealtimeProvider";

/**
 * サーバーとの接続が切れたままの時に出す、控えめな知らせ。つながり直したら、すぐに消える（消える動きは付けない）。
 * 失敗ではなく「いま直している」ことなので、赤ではなく灯りの色で出す。
 */
export function ConnectionNotice({ className }: { className?: string }) {
  const lost = useConnectionLost();
  if (!lost) return null;
  return (
    <div
      role="status"
      className={cx(
        "flex animate-pop items-center gap-3 rounded-md border-[0.09rem] border-lamp bg-lamp-wash py-2.5 pr-4 pl-2.5 text-sm",
        className,
      )}
    >
      {/* 灯りの色の丸の中で、つなぎ直している印が回る */}
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-lamp text-on-lamp">
        <Spinner />
      </span>
      サーバーとつながっていません。つなぎ直しています。
    </div>
  );
}
