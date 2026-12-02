// いまの様子の 1 言（灯り・札・言葉）。言葉そのものは `src/status-words.ts`。
import type { ReactNode } from "react";
import { cx } from "./cx";
import { Swap } from "./motion";

/** 様子の言葉の左の灯り。`lit` は点いている（呼べる・映せる）、`off` は輪だけ（つながらない）、`dim` は分からない。 */
export function StatusLamp({
  state,
  breathe = false,
}: {
  state: "lit" | "off" | "dim";
  /** 光の輪が、息をするように、ふくらんで消える。その面でいちばん見てほしい灯り 1 つだけに付ける。 */
  breathe?: boolean;
}) {
  return (
    <span aria-hidden="true" className="relative inline-flex size-[0.62em] shrink-0">
      {state === "lit" && breathe && (
        <span className="absolute inset-0 animate-breathe rounded-full bg-lamp" />
      )}
      <span
        className={cx(
          "relative block size-full rounded-full",
          state === "lit"
            ? "bg-lamp"
            : state === "off"
              ? // 行き先の選んだ行の上では、行の字の色（薄い色は、塗りの上で消えるので）
                "border-[0.14em] border-current text-ink-soft group-data-selected/nav:text-inherit"
              : "bg-current opacity-25",
        )}
      />
    </span>
  );
}

/** 様子の札（通話中・この端末）。`lamp` は灯りの色（通話中・呼び出し中・放送中）、`plate` は表札の色（この端末）。 */
export function StatusChip({
  tone,
  icon,
  children,
}: {
  tone: "lamp" | "plate";
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-[0.3em] whitespace-nowrap rounded-sm py-[0.12em] pr-[0.5em] pl-[0.4em]",
        tone === "lamp"
          ? "bg-lamp text-on-lamp"
          : // 行き先の選んだ行（骨組みの色の塗り＝表札と同じ色）の上では、白抜きにして、塗りに溶けないようにする
            "bg-plate text-on-plate group-data-selected/nav:bg-surface group-data-selected/nav:text-frame-ink",
      )}
    >
      <span className="flex shrink-0 [&>svg]:size-[0.8em]">{icon}</span>
      {children}
    </span>
  );
}

/**
 * 様子の 1 言。`id` が変わると、新しい言葉が、すぐに下から短く出る（言葉は、動きを待たずに変わる）。
 * `quiet` は、できない様子（つながらない・分からない）の薄い字。`after` は、言葉の後ろに小さく添える物（「18:40 から」）。
 */
export function StatusWord({
  id,
  quiet = false,
  after,
  children,
}: {
  id: string;
  quiet?: boolean;
  after?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Swap
      id={id}
      className={cx(
        "inline-flex flex-wrap items-center gap-x-[0.35em] gap-y-1",
        quiet && "text-ink-soft",
      )}
    >
      {/* 灯りと言葉は、離さない（折れる時は、後ろに添えた物だけが、次の行へ回る） */}
      <span className="inline-flex items-center gap-[0.35em] whitespace-nowrap">{children}</span>
      {after && <span className="font-sans text-[0.72em] font-bold text-ink-soft">{after}</span>}
    </Swap>
  );
}

/**
 * 様子の言葉の後ろに添える、小さな札（カメラの「首振り」）。
 * クライアントでは、枠を付けない（四角いボタンの隣で、押せる物に見えるため）。絵と、うすい字だけ。
 */
export function SmallChip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-[0.3em] whitespace-nowrap rounded-sm border border-line-strong bg-surface py-[0.1em] pr-[0.6em] pl-[0.4em] font-display font-extrabold text-ink web:border-0 web:bg-transparent web:p-0 web:font-bold web:text-ink-soft">
      <span className="flex shrink-0 [&>svg]:size-[1.1em]">{icon}</span>
      {children}
    </span>
  );
}
