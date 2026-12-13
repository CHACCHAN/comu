import { type ReactNode, useCallback, useEffect, useRef } from "react";
import { GlassActionButton } from "../liquid-glass";
import "./glass-rules";
import { cx } from "./cx";

/** 色（`Button` の同じ名前の色と、同じ役目）。 */
type Variant = "primary" | "frame";

const TINTED: Record<Variant, string> = {
  primary: "bg-sun text-on-sun",
  frame: "bg-frame text-on-frame",
};

/** よく使う言葉の、している間と、できた時の言い方（`pendingLabel`・`successLabel` を渡さない時）。 */
const WORDS: Record<string, readonly [pending: string, done: string]> = {
  保存する: ["保存しています", "保存しました"],
  追加する: ["追加しています", "追加しました"],
  登録する: ["登録しています", "登録しました"],
  決める: ["決めています", "決めました"],
};

/** 押してから、これだけ待っても、仕事が始まらなければ（入れた物が足りない時など）、止まったと見る。 */
const START_MS = 200;
/** 仕事が終わったように見えてから、これだけ待つ（続けて 2 つの仕事をする時の、間の一瞬を、終わりと数えない）。 */
const SETTLE_MS = 120;
/** できた印を見せてから、ふだんの形に戻るまで（`again`）。 */
const AGAIN_MS = 1_800;

type Run = {
  started: boolean;
  resolve: () => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout> | undefined;
};

/**
 * その面の主役の、時間のかかる操作 1 つ（保存する・追加する・決める・登録する）。Liquid Glass UI の Action Button
 * （`src/liquid-glass/glass-action-button.tsx`）: 言葉の右に、絵のしずくが離れて浮き、押すと、しずくが本体に溶け込んで、
 * 回る輪になる。できたら、チェックが描かれて、ガラスがふくらむ。できなかったら、しずくが、また離れる。
 *
 * 使い方は、`Button` の `busy` と同じ: 仕事をしている間は `busy`、できなかった時は `failed`（訳の言葉は、呼ぶ側が、欄の下や
 * 板の中に出す）。ライブラリのボタンは、仕事の終わりを Promise で受けるので、ここが、`busy` の動きを Promise に直して渡す。
 * 押しても `busy` にならなかった時（入れた物が足りない・変える所が無い）は、止まったと見て、しずくを戻す。
 *
 * - `<form>` の中（`DialogFooter` の中でも）では、`type="submit"`。押すと、form の `onSubmit` が走る（Enter で送る時も、ブラウザは、
 *   このボタンを押した事にするので、同じ道を通る）。form の外では、`onPress`。
 * - している間と、できた後は、もう 1 度押しても、送らない。できた後も、板を閉じずに、続けて押す所では、`again`
 *   （少しして、しずくが、また離れ、押せるようになる）。
 * - 読み上げの名前は、いつも `children`（「保存する」）。途中と、できた時の言葉（`pendingLabel`・`successLabel`。よく使う言葉は、
 *   渡さなくても、ここが言い換える）は、中の status が読む。
 * - 大きさは、押す所 3rem（クライアントの、ほかのボタンと同じ）。壁のタブレットの大きさは、持たない（キオスクには、こういう操作が無い）。
 */
export function ActionButton({
  children,
  busy,
  failed = false,
  onPress,
  pendingLabel,
  successLabel,
  icon,
  variant = "primary",
  block = false,
  again = false,
  type = "button",
  disabled = false,
  className,
}: {
  /** ふだんの言葉（読み上げの名前にもなる）。 */
  children: string;
  /** 仕事をしている間か。 */
  busy: boolean;
  /** 仕事が、できなかったか（終わった時に見る）。 */
  failed?: boolean;
  /** form の外で使う時の、押した時の働き。 */
  onPress?: () => void;
  /** している間の言葉（「保存しています」）。 */
  pendingLabel?: string;
  /** できた時の言葉（「保存しました」）。 */
  successLabel?: string;
  /** しずくの絵（無ければ、矢印）。 */
  icon?: ReactNode;
  variant?: Variant;
  block?: boolean;
  again?: boolean;
  type?: "button" | "submit";
  disabled?: boolean;
  className?: string;
}) {
  const run = useRef<Run | null>(null);
  /** 押しても、送らない間か（している間・できた後）。 */
  const locked = useRef(false);
  const state = useRef({ busy, failed });
  state.current = { busy, failed };
  const unlock = useRef<ReturnType<typeof setTimeout>>(undefined);

  const finish = useCallback(
    (ok: boolean) => {
      const current = run.current;
      if (!current) return;
      clearTimeout(current.timer);
      run.current = null;
      if (ok) {
        current.resolve();
        // できた後は、閉じる板なら、そのまま。続けて押す所では、少しして、また押せる
        if (again) unlock.current = setTimeout(() => (locked.current = false), AGAIN_MS);
      } else {
        locked.current = false;
        current.reject(new Error("stopped"));
      }
    },
    [again],
  );

  // `busy` の動きを、仕事の終わりに直す
  useEffect(() => {
    const current = run.current;
    if (!current) return;
    if (busy) {
      current.started = true;
      clearTimeout(current.timer);
      return;
    }
    if (!current.started) return;
    current.timer = setTimeout(() => {
      if (!state.current.busy) finish(!state.current.failed);
    }, SETTLE_MS);
  }, [busy, finish]);

  useEffect(
    () => () => {
      clearTimeout(run.current?.timer);
      clearTimeout(unlock.current);
    },
    [],
  );

  const act = useCallback(() => {
    locked.current = true;
    clearTimeout(unlock.current);
    const work = new Promise<void>((resolve, reject) => {
      run.current = {
        started: state.current.busy,
        resolve,
        reject,
        // 仕事が始まらなければ、止まった
        timer: setTimeout(() => {
          if (run.current && !run.current.started) finish(false);
        }, START_MS),
      };
    });
    onPress?.();
    return work;
  }, [finish, onPress]);

  return (
    <GlassActionButton
      type={type}
      size="lg"
      material="tinted"
      disabled={disabled}
      onAction={act}
      // している間・できた後は、送らない（ライブラリは、自分の働きは止めるが、form へ送るのは止めない）
      onClickCapture={(event) => {
        if (locked.current) event.preventDefault();
      }}
      pendingLabel={pendingLabel ?? WORDS[children]?.[0]}
      successLabel={successLabel ?? WORDS[children]?.[1]}
      icon={icon}
      resetAfter={again ? AGAIN_MS : 0}
      className={cx(
        // 字は、ほかのボタンと同じ（ライブラリの px の大きさを、rem で上書きする。「文字サイズ」が効く）
        "text-base! font-bold! leading-tight md:text-lg! client:md:text-base! [&_[data-glass-drop]_svg]:size-5!",
        TINTED[variant],
        block && "w-full",
        className,
      )}
    >
      {children}
    </GlassActionButton>
  );
}
