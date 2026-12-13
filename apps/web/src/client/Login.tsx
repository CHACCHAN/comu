import { Link, useLocation } from "react-router";
import { loginUrl } from "../api";
import { Button } from "../ui/Button";
import { ChevronRightIcon } from "../ui/icons";
import { Notice } from "../ui/Notice";
import { RoomsTalking } from "../ui/RoomsTalking";
import { TextSizeSwitch } from "../ui/TextSize";
import { PageHero, WebFrame } from "../ui/WebPage";
import { Wordmark } from "../ui/Wordmark";

/**
 * クライアント（`/ui`）で、まだログインしていない時の画面。入口のページの形:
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
    <WebFrame brand={<Wordmark />} bottom={<TextSizeSwitch />}>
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
            <Button asChild variant="primary" size="lg">
              <a href={loginUrl(returnTo)}>
                ログイン
                <ChevronRightIcon />
              </a>
            </Button>
            <Button asChild variant="quiet">
              <Link to="/kiosk">タブレットとして登録する</Link>
            </Button>
          </>
        }
        picture={<RoomsTalking from="リビング" to="キッチン" />}
      />
    </WebFrame>
  );
}
