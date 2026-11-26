import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { loginUrl } from "../api";
import { cx } from "../ui/cx";
import { Notice } from "../ui/Notice";
import { Plate } from "../ui/Plate";
import { Wordmark } from "../ui/Wordmark";

/** ログインも登録もしていない時の入口。 */
export function Welcome() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const loginFailed = params.get("login") === "failed";
  // ログインのあとに戻る先。失敗の印は持ち越さない
  params.delete("login");
  const search = params.toString();
  const returnTo = location.pathname + (search ? `?${search}` : "");

  return (
    <main className="page-gutter mx-auto grid min-h-dvh w-full max-w-7xl content-center gap-x-16 gap-y-10 py-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
      <div className="flex flex-col gap-6 lg:gap-9">
        <Wordmark className="text-4xl leading-none lg:text-5xl" />
        <RoomsTalking />
        <h1 className="text-2xl font-bold lg:text-3xl">
          <span className="inline-block">部屋と部屋を、</span>
          <span className="inline-block">声とカメラでつなぎます</span>
        </h1>
      </div>

      <div className="flex flex-col gap-4">
        {loginFailed && (
          <Notice tone="danger">ログインできませんでした。もう一度試してください。</Notice>
        )}
        <Choice
          primary
          title="ログイン"
          detail="スマホやパソコンで使う"
          render={(className, children) => (
            <a href={loginUrl(returnTo)} className={className}>
              {children}
            </a>
          )}
        />
        <Choice
          title="この端末をタブレットとして登録する"
          detail="部屋に置くタブレットは、こちら"
          render={(className, children) => (
            <Link to="/pair" className={className}>
              {children}
            </Link>
          )}
        />
      </div>
    </main>
  );
}

/** 入口の大きな選択肢。行き先がリンクなので、中身と見た目だけを決めて、要素は呼ぶ側が作る。 */
function Choice({
  title,
  detail,
  primary = false,
  render,
}: {
  title: string;
  detail: string;
  primary?: boolean;
  render: (className: string, children: ReactNode) => ReactNode;
}) {
  return render(
    cx(
      "flex min-h-24 flex-col justify-center gap-1 rounded-md px-6 py-5 transition-[background-color,transform] duration-150 active:scale-[0.99]",
      primary
        ? "bg-ai text-on-ai hover:bg-ai-strong active:bg-ai-strong"
        : "border-[1.5px] border-line-strong bg-surface text-ink hover:bg-ai-wash active:bg-ai-wash",
    ),
    <>
      <span className="text-balance text-xl font-bold leading-snug">{title}</span>
      <span className={cx("text-base", primary ? "text-on-ai/85" : "text-ink-soft")}>{detail}</span>
    </>,
  );
}

/** 名札と名札の間を声が行き来する絵。comu が何をするものかを、言葉より先に見せる。 */
function RoomsTalking() {
  return (
    <div aria-hidden="true" className="flex items-center gap-3 sm:gap-4">
      <Plate size="lg">リビング</Plate>
      <span className="flex max-w-24 min-w-0 flex-1 items-center justify-between">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="size-2.5 shrink-0 animate-voice rounded-full bg-lamp"
            style={{ animationDelay: `${i * 0.22}s` }}
          />
        ))}
      </span>
      <Plate size="lg">キッチン</Plate>
    </div>
  );
}
