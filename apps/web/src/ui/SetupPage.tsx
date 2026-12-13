import { type ReactNode, useId } from "react";
import { PANEL } from "./Card";
import { cx } from "./cx";

/**
 * 初めの設定の画面の形（iOS の、初めて電源を入れた時の画面。キオスクの登録の番号）: まん中の細い柱に、上から、
 * 小さな絵（`picture`）・大きな見出し・短い 1 行（`note`）・中身（番号など）・押す所（`actions`）を、まん中に寄せて並べる。
 * 画面の枠（`WebFrame`）の中に置く。高さが余る時は、柱ごと、上下のまん中に来る。足りない時は、画面を送る。
 * 見出しは、その画面の名前（`h1`）。
 */
export function SetupPage({
  picture,
  title,
  note,
  children,
  actions,
}: {
  picture?: ReactNode;
  title: ReactNode;
  note?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[40rem] flex-1 flex-col items-center justify-center gap-6 px-4 py-6 text-center md:px-6">
      {picture && (
        <div aria-hidden="true" className="flex justify-center">
          {picture}
        </div>
      )}
      <div className="flex flex-col items-center gap-3">
        <h1 className="text-balance font-display text-3xl font-extrabold leading-tight">{title}</h1>
        {note && <p className="max-w-[26em] text-base text-ink-soft md:text-xl">{note}</p>}
      </div>
      {children && <div className="flex w-full flex-col gap-6">{children}</div>}
      {actions && <div className="flex flex-col items-center gap-4">{actions}</div>}
    </div>
  );
}

/** 初めの設定の画面の中の、左寄せに戻す所（知らせを置く時）。 */
export function SetupBody({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4 text-left">{children}</div>;
}

/**
 * 初めの設定の画面の、手順。丸い面 1 つに、番号を振った短い行を、詰めて並べる（行の間に線は引かない）。
 * 見出し（`title`）は、面の外の左上に、小さく（iOS の「設定」の、まとまりの見出し）。読み上げでは、順番のある一覧。
 */
export function SetupSteps({ title, steps }: { title: string; steps: readonly string[] }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2 text-left">
      <h2 id={headingId} className="px-4 font-bold text-ink-soft text-sm md:px-5">
        {title}
      </h2>
      <ol className={cx("flex flex-col gap-2.5 px-4 py-4 md:px-5", PANEL)}>
        {steps.map((step, index) => (
          <li key={step} className="flex items-start gap-3 text-base md:text-lg">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-frame-wash font-bold font-display text-sm tabular-nums"
            >
              {index + 1}
            </span>
            <span className="min-w-0 text-pretty">{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
