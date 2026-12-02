import { Link, useLocation } from "react-router";
import { loginUrl } from "../api";
import { buttonClass } from "../ui/Button";
import { ChevronRightIcon } from "../ui/icons";
import { Notice } from "../ui/Notice";
import { Plate } from "../ui/Plate";
import { TextSizeSwitch } from "../ui/TextSize";
import { PageHero, WebFrame } from "../ui/WebPage";
import { Wordmark } from "../ui/Wordmark";

/**
 * クライアント（`/ui`）で、まだログインしていない時の画面。ふつうの Web の、入口のページの形:
 * 上の帯に「comu」、大きな見出しと「ログイン」、右（スマホでは下）に、部屋と部屋が声でつながる絵。
 * 部屋に置くタブレットにする時は、「ログイン」の横の小さな入口から、キオスク（`/kiosk`）へ行く。
 * くり返す動きは 1 つ（名札の間を行き来する声）。
 */
export function Login() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const loginFailed = params.get("login") === "failed";
  // ログインのあとに戻る先。失敗の印は持ち越さない
  params.delete("login");
  const search = params.toString();
  const returnTo = location.pathname + (search ? `?${search}` : "");

  return (
    <WebFrame brand={<Wordmark className="text-xl md:text-2xl" />} bottom={<TextSizeSwitch />}>
      <PageHero
        title={
          // 言葉の切れ目でだけ、折り返す
          <>
            <span className="inline-block">部屋と部屋を、</span>
            <span className="inline-block">声とカメラで</span>
            <span className="inline-block">つなぎます</span>
          </>
        }
        note="スマホやパソコンから、部屋のタブレットを呼び出せます"
        notice={
          loginFailed && (
            <Notice tone="danger">ログインできませんでした。もう一度試してください。</Notice>
          )
        }
        actions={
          <>
            <a
              href={loginUrl(returnTo)}
              className={buttonClass({ variant: "primary", size: "lg" })}
            >
              ログイン
              <ChevronRightIcon className="size-6 shrink-0" />
            </a>
            <Link to="/kiosk" className={buttonClass({ variant: "quiet" })}>
              タブレットとして登録する
            </Link>
          </>
        }
        picture={<RoomsTalking />}
      />
    </WebFrame>
  );
}

/** 名札と名札の間を、声が行き来する絵。comu が何をするものかを、言葉より先に見せる。 */
function RoomsTalking() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <Plate size="hero" lamp="lit" className="shrink-0">
        リビング
      </Plate>
      <span className="flex w-28 items-center justify-between">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="size-3 shrink-0 animate-voice bg-lamp"
            style={{ animationDelay: `${i * 0.22}s` }}
          />
        ))}
      </span>
      <Plate size="hero" lamp="lit" className="shrink-0">
        キッチン
      </Plate>
    </div>
  );
}
