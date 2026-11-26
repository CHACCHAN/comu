import { cx } from "./cx";

/**
 * 待っている印。うすい輪の上を、丸い灯りが回る。色は、置いた所の字の色。
 * 動きを減らす設定の端末では、止まった輪になる。
 */
export function Spinner({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cx("relative inline-block size-5 shrink-0", className)}>
      <span className="absolute inset-0 rounded-full border-[0.16rem] border-current opacity-25" />
      <span className="absolute inset-0 animate-spin">
        <span className="absolute top-0 left-1/2 size-[34%] -translate-x-1/2 -translate-y-[18%] rounded-full bg-current" />
      </span>
    </span>
  );
}
